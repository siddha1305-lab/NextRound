from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

from app.db import get_session
from app.llm import generate_drill
from app.models import Debrief, Drill, Question
from app.taxonomy import TAXONOMY

router = APIRouter(prefix="/api", tags=["drills"])


class DrillRead(BaseModel):
    id: int
    taxonomy_node: str
    skill_label: str
    source_question_id: Optional[int]
    source_debrief_id: Optional[int]
    question_summary: Optional[str]
    company: Optional[str]
    prompt: str
    follow_up_probe: Optional[str]
    status: str
    created_at: str
    completed_at: Optional[str]


def _to_drill_read(drill: Drill, question: Optional[Question], debrief: Optional[Debrief]) -> DrillRead:
    return DrillRead(
        id=drill.id,
        taxonomy_node=drill.taxonomy_node,
        skill_label=TAXONOMY.get(drill.taxonomy_node, {}).get("label", drill.taxonomy_node),
        source_question_id=drill.source_question_id,
        source_debrief_id=drill.source_debrief_id,
        question_summary=question.summary if question else None,
        company=debrief.company if debrief else None,
        prompt=drill.prompt,
        follow_up_probe=drill.follow_up_probe,
        status=drill.status,
        created_at=drill.created_at.isoformat(),
        completed_at=drill.completed_at.isoformat() if drill.completed_at else None,
    )


@router.post("/questions/{question_id}/drill", response_model=DrillRead, status_code=201)
def create_drill(question_id: int, session: Session = Depends(get_session)) -> DrillRead:
    """FR4.1/FR4.2 — a drill grounded in one specific struggled-with question, one level
    deeper, with a follow-up conditioned on what the interviewer actually pushed on."""
    question = session.get(Question, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    if question.taxonomy_node is None:
        raise HTTPException(status_code=400, detail="This question has no assigned skill yet")

    debrief = session.get(Debrief, question.debrief_id)
    node = TAXONOMY.get(question.taxonomy_node, {})

    try:
        generated = generate_drill(
            skill_label=node.get("label", question.taxonomy_node),
            skill_description=node.get("description", ""),
            question_summary=question.summary,
            topics=question.topics_raw,
            self_assessment=question.self_assessment,
            probe_detail=question.probe_detail,
            round_type=debrief.round_type if debrief else None,
        )
    except Exception:
        raise HTTPException(status_code=502, detail="Drill generation failed — try again.")

    drill = Drill(
        taxonomy_node=question.taxonomy_node,
        source_question_id=question.id,
        source_debrief_id=question.debrief_id,
        prompt=generated["prompt"],
        follow_up_probe=generated["follow_up_probe"],
    )
    session.add(drill)
    session.commit()
    session.refresh(drill)
    return _to_drill_read(drill, question, debrief)


@router.get("/drills", response_model=List[DrillRead])
def list_drills(session: Session = Depends(get_session)) -> List[DrillRead]:
    drills = session.exec(select(Drill).order_by(Drill.created_at.desc())).all()
    result = []
    for drill in drills:
        question = session.get(Question, drill.source_question_id) if drill.source_question_id else None
        debrief = session.get(Debrief, drill.source_debrief_id) if drill.source_debrief_id else None
        result.append(_to_drill_read(drill, question, debrief))
    return result


class DrillStatusUpdate(BaseModel):
    status: str  # "open" | "done"


@router.patch("/drills/{drill_id}", response_model=DrillRead)
def update_drill_status(
    drill_id: int, payload: DrillStatusUpdate, session: Session = Depends(get_session)
) -> DrillRead:
    """FR4.3 — completion is what feeds back into the skill model (see skills.py)."""
    if payload.status not in ("open", "done"):
        raise HTTPException(status_code=422, detail="status must be 'open' or 'done'")
    drill = session.get(Drill, drill_id)
    if drill is None:
        raise HTTPException(status_code=404, detail="Drill not found")

    drill.status = payload.status
    drill.completed_at = datetime.utcnow() if payload.status == "done" else None
    session.add(drill)
    session.commit()
    session.refresh(drill)

    question = session.get(Question, drill.source_question_id) if drill.source_question_id else None
    debrief = session.get(Debrief, drill.source_debrief_id) if drill.source_debrief_id else None
    return _to_drill_read(drill, question, debrief)
