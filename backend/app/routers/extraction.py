import anthropic
from fastapi import APIRouter, Depends, HTTPException
from pydantic import ValidationError
from sqlmodel import Session, select

from app.db import get_session
from app.llm import extract_debrief, map_questions_to_taxonomy
from app.models import Debrief, Question
from app.schemas import DebriefCorrection, DebriefRead, ExtractionResult

router = APIRouter(prefix="/api/debriefs", tags=["extraction"])


@router.post("/{debrief_id}/extract", response_model=ExtractionResult)
def run_extraction(debrief_id: int, session: Session = Depends(get_session)) -> ExtractionResult:
    debrief = session.get(Debrief, debrief_id)
    if debrief is None:
        raise HTTPException(status_code=404, detail="Debrief not found")

    try:
        result = extract_debrief(debrief.raw_dump)
    except anthropic.APITimeoutError:
        _mark_failed(session, debrief)
        raise HTTPException(status_code=504, detail="Extraction timed out. Your dump is saved — try again.")
    except anthropic.RateLimitError:
        _mark_failed(session, debrief)
        raise HTTPException(status_code=429, detail="Rate limited. Your dump is saved — try again shortly.")
    except anthropic.APIError:
        _mark_failed(session, debrief)
        raise HTTPException(status_code=502, detail="Extraction failed. Your dump is saved — try again.")
    except (ValidationError, ValueError):
        _mark_failed(session, debrief)
        raise HTTPException(
            status_code=502, detail="Extraction returned something unexpected. Your dump is saved — try again."
        )

    return result


def _mark_failed(session: Session, debrief: Debrief) -> None:
    debrief.extraction_status = "failed"
    session.add(debrief)
    session.commit()


@router.post("/{debrief_id}/confirm", response_model=DebriefRead)
def confirm_extraction(
    debrief_id: int, payload: DebriefCorrection, session: Session = Depends(get_session)
) -> Debrief:
    """Persists the user-corrected extraction. This, not the raw model draft, is what
    downstream features (skill model, drills) will read from (FR2.3)."""
    debrief = session.get(Debrief, debrief_id)
    if debrief is None:
        raise HTTPException(status_code=404, detail="Debrief not found")

    existing_questions = session.exec(select(Question).where(Question.debrief_id == debrief_id)).all()
    for question in existing_questions:
        session.delete(question)

    # Taxonomy mapping runs here — on the user-corrected questions, not the raw
    # model draft (see plan: mapping is structurally post-edit). A mapping failure
    # must never fail the save: nodes stay null and remain user-assignable.
    node_by_index: dict[int, str] = {}
    try:
        node_by_index = map_questions_to_taxonomy(
            [{"summary": q.summary, "topics": q.topics} for q in payload.questions],
            debrief.round_type,
        )
    except Exception:
        pass

    for index, q in enumerate(payload.questions):
        session.add(
            Question(
                debrief_id=debrief_id,
                order_index=index,
                summary=q.summary,
                verbatim_fragments=q.verbatim_fragments,
                self_assessment=q.self_assessment.value,
                interviewer_signal=q.interviewer_signal.value,
                probe_detail=q.probe_detail,
                topics_raw=q.topics,
                taxonomy_node=node_by_index.get(index),
            )
        )

    debrief.duration_minutes = payload.duration_minutes
    debrief.overall_mood = payload.overall_mood
    debrief.not_covered = payload.not_covered
    debrief.uncertain = payload.uncertain
    debrief.extraction_status = "extracted"

    session.add(debrief)
    session.commit()
    session.refresh(debrief)
    return debrief
