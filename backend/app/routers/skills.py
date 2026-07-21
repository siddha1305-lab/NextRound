from dataclasses import dataclass
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

from app.db import get_session
from app.models import Debrief, Drill, Question
from app.taxonomy import TAXONOMY, VALID_NODE_IDS

router = APIRouter(prefix="/api", tags=["skills"])

# weak = -1, okay = 0, strong = +1 (SPEC scoring contract); not_stated carries no signal.
ASSESSMENT_VALUE = {"weak": -1.0, "okay": 0.0, "strong": 1.0}

# A completed drill is deliberate practice, not a re-assessed round — it contributes
# a neutral ("okay"-equivalent) point, nudging score/confidence without claiming
# mastery the user hasn't actually demonstrated again (FR4.3).
DRILL_COMPLETION_VALUE = 0.0

# Per-step recency decay: each older evidence point counts 70% of the next-newer one.
RECENCY_DECAY = 0.7


class EvidenceRead(BaseModel):
    source: str  # "debrief" | "drill"
    question_id: Optional[int]
    debrief_id: Optional[int]
    drill_id: Optional[int]
    company: Optional[str]
    round_type: Optional[str]
    created_at: str
    summary: str
    self_assessment: str  # real value, or "practiced" for a completed drill
    probe_detail: Optional[str]


class SkillRead(BaseModel):
    node_id: str
    label: str
    category: str
    score: float  # recency-weighted aggregate in [-1, 1]
    confidence: int  # number of contributing debriefs + completed drills
    trend: Optional[str]  # "up" | "down" | "flat" | None (needs >= 3 scored points)
    is_pattern: bool  # same weakness across >= 2 rounds (FR3.4) — debrief evidence only
    pattern_companies: List[str]
    evidence: List[EvidenceRead]


@dataclass
class _Point:
    timestamp: datetime
    value: Optional[float]
    evidence: EvidenceRead
    is_weak_debrief_evidence: bool
    company: Optional[str]


@router.get("/skills", response_model=List[SkillRead])
def get_skills(session: Session = Depends(get_session)) -> List[SkillRead]:
    """The skill model, computed on read — no stored scores. Weaknesses ranked first."""
    question_rows = session.exec(
        select(Question, Debrief)
        .join(Debrief, Question.debrief_id == Debrief.id)
        .where(Question.taxonomy_node.is_not(None))  # type: ignore[union-attr]
    ).all()

    completed_drills = session.exec(select(Drill).where(Drill.status == "done")).all()

    by_node: dict[str, list[_Point]] = {}

    for question, debrief in question_rows:
        by_node.setdefault(question.taxonomy_node, []).append(
            _Point(
                timestamp=debrief.created_at,
                value=ASSESSMENT_VALUE.get(question.self_assessment, None),
                evidence=EvidenceRead(
                    source="debrief",
                    question_id=question.id,
                    debrief_id=debrief.id,
                    drill_id=None,
                    company=debrief.company,
                    round_type=debrief.round_type,
                    created_at=debrief.created_at.isoformat(),
                    summary=question.summary,
                    self_assessment=question.self_assessment,
                    probe_detail=question.probe_detail,
                ),
                is_weak_debrief_evidence=question.self_assessment == "weak",
                company=debrief.company,
            )
        )

    for drill in completed_drills:
        timestamp = drill.completed_at or drill.created_at
        by_node.setdefault(drill.taxonomy_node, []).append(
            _Point(
                timestamp=timestamp,
                value=DRILL_COMPLETION_VALUE,
                evidence=EvidenceRead(
                    source="drill",
                    question_id=drill.source_question_id,
                    debrief_id=drill.source_debrief_id,
                    drill_id=drill.id,
                    company=None,
                    round_type=None,
                    created_at=timestamp.isoformat(),
                    summary=f"Practiced: {drill.prompt}",
                    self_assessment="practiced",
                    probe_detail=None,
                ),
                is_weak_debrief_evidence=False,
                company=None,
            )
        )

    skills: List[SkillRead] = []
    for node_id, points in by_node.items():
        node = TAXONOMY[node_id]
        points.sort(key=lambda p: p.timestamp)

        scored = [p for p in points if p.value is not None]

        score = 0.0
        if scored:
            total_weight = 0.0
            weighted_sum = 0.0
            for position, p in enumerate(scored):
                weight = RECENCY_DECAY ** (len(scored) - 1 - position)
                weighted_sum += weight * p.value
                total_weight += weight
            score = weighted_sum / total_weight

        trend: Optional[str] = None
        if len(scored) >= 3:
            values = [p.value for p in scored]
            recent = sum(values[-2:]) / 2
            prior = sum(values[:-2]) / len(values[:-2])
            trend = "up" if recent > prior else "down" if recent < prior else "flat"

        weak_debrief_ids = {
            p.evidence.debrief_id for p in points if p.is_weak_debrief_evidence
        }
        is_pattern = len(weak_debrief_ids) >= 2
        pattern_companies = (
            sorted({p.company for p in points if p.is_weak_debrief_evidence and p.company})
            if is_pattern
            else []
        )

        confidence = len(
            {(p.evidence.source, p.evidence.debrief_id, p.evidence.drill_id) for p in points}
        )

        skills.append(
            SkillRead(
                node_id=node_id,
                label=node["label"],
                category=node["category"],
                score=round(score, 3),
                confidence=confidence,
                trend=trend,
                is_pattern=is_pattern,
                pattern_companies=pattern_companies,
                evidence=[p.evidence for p in reversed(points)],  # newest first
            )
        )

    # Weaknesses first (lowest score), ties broken by more evidence.
    skills.sort(key=lambda s: (s.score, -s.confidence))
    return skills


class NodeReassignment(BaseModel):
    taxonomy_node: str


@router.patch("/questions/{question_id}/node", response_model=dict)
def reassign_node(
    question_id: int, payload: NodeReassignment, session: Session = Depends(get_session)
) -> dict:
    """User override of the taxonomy mapping — closes the silent-miss loop (see plan)."""
    if payload.taxonomy_node not in VALID_NODE_IDS:
        raise HTTPException(status_code=422, detail="Unknown taxonomy node")
    question = session.get(Question, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    question.taxonomy_node = payload.taxonomy_node
    session.add(question)
    session.commit()
    return {"id": question_id, "taxonomy_node": payload.taxonomy_node}


@router.get("/taxonomy", response_model=dict)
def get_taxonomy() -> dict:
    """The fixed node list, for the frontend's reassignment dropdown."""
    return TAXONOMY
