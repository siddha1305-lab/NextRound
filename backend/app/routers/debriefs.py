from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, or_, select

from app.db import get_session
from app.models import Debrief, Drill, Question
from app.schemas import DebriefCreate, DebriefRead, QuestionRead, SuggestionsRead

router = APIRouter(prefix="/api/debriefs", tags=["debriefs"])


@router.get("/suggestions", response_model=SuggestionsRead)
def get_suggestions(session: Session = Depends(get_session)) -> SuggestionsRead:
    """Company + round_type values from past entries, most-recently-used first (FR1.1)."""
    rows = session.exec(
        select(Debrief.company, Debrief.round_type).order_by(Debrief.created_at.desc())
    ).all()

    companies: List[str] = []
    round_types: List[str] = []
    for company, round_type in rows:
        if company and company not in companies:
            companies.append(company)
        if round_type and round_type not in round_types:
            round_types.append(round_type)

    return SuggestionsRead(companies=companies, round_types=round_types)


@router.post("", response_model=DebriefRead, status_code=201)
def create_debrief(payload: DebriefCreate, session: Session = Depends(get_session)) -> Debrief:
    """Persists the raw dump immediately, before any model call (NFR4)."""
    debrief = Debrief(
        raw_dump=payload.raw_dump,
        company=payload.company,
        round_type=payload.round_type.value,
    )
    session.add(debrief)
    session.commit()
    session.refresh(debrief)
    return debrief


@router.get("", response_model=List[DebriefRead])
def list_debriefs(session: Session = Depends(get_session)) -> List[Debrief]:
    return session.exec(select(Debrief).order_by(Debrief.created_at.desc())).all()


@router.get("/{debrief_id}", response_model=DebriefRead)
def get_debrief(debrief_id: int, session: Session = Depends(get_session)) -> Debrief:
    debrief = session.get(Debrief, debrief_id)
    if debrief is None:
        raise HTTPException(status_code=404, detail="Debrief not found")
    return debrief


@router.get("/{debrief_id}/questions", response_model=List[QuestionRead])
def list_questions(debrief_id: int, session: Session = Depends(get_session)) -> List[Question]:
    if session.get(Debrief, debrief_id) is None:
        raise HTTPException(status_code=404, detail="Debrief not found")
    return session.exec(
        select(Question).where(Question.debrief_id == debrief_id).order_by(Question.order_index)
    ).all()


@router.delete("/{debrief_id}", status_code=204)
def delete_debrief(debrief_id: int, session: Session = Depends(get_session)) -> None:
    """Deletes a debrief and everything grounded in it (questions, drills). Since the
    skill model is computed on read (see skills.py), this is reflected immediately —
    no cache or stored score to invalidate."""
    debrief = session.get(Debrief, debrief_id)
    if debrief is None:
        raise HTTPException(status_code=404, detail="Debrief not found")

    questions = session.exec(select(Question).where(Question.debrief_id == debrief_id)).all()
    question_ids = [q.id for q in questions]

    drills = session.exec(
        select(Drill).where(
            or_(Drill.source_debrief_id == debrief_id, Drill.source_question_id.in_(question_ids))
        )
    ).all()
    for drill in drills:
        session.delete(drill)

    for question in questions:
        session.delete(question)

    session.delete(debrief)
    session.commit()
