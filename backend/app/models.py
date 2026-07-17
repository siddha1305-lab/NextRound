from datetime import datetime
from typing import List, Optional

from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel


class Debrief(SQLModel, table=True):
    """A single free-text brain-dump plus the model's structured extraction (FR1-FR2)."""

    id: Optional[int] = Field(default=None, primary_key=True)
    raw_dump: str

    company: Optional[str] = None
    round_type: Optional[str] = None
    duration_minutes: Optional[int] = None
    overall_mood: Optional[str] = None
    not_covered: List[str] = Field(default_factory=list, sa_column=Column(JSON))
    uncertain: List[str] = Field(default_factory=list, sa_column=Column(JSON))

    # pending -> extracted -> failed; drives the NFR4 retry affordance.
    extraction_status: str = Field(default="pending")

    created_at: datetime = Field(default_factory=datetime.utcnow)


class Question(SQLModel, table=True):
    """One extracted question within a debrief (FR2), later mapped onto the skill taxonomy (FR3)."""

    id: Optional[int] = Field(default=None, primary_key=True)
    debrief_id: int = Field(foreign_key="debrief.id", index=True)
    order_index: int = 0

    summary: str
    verbatim_fragments: List[str] = Field(default_factory=list, sa_column=Column(JSON))
    self_assessment: str = "not_stated"  # strong | okay | weak | not_stated
    interviewer_signal: str = "not_stated"  # positive | neutral | probing | negative | not_stated
    probe_detail: Optional[str] = None
    topics_raw: List[str] = Field(default_factory=list, sa_column=Column(JSON))

    # Fixed taxonomy node id, or "other". Null until the mapping pass (M3) runs;
    # user-editable afterward so a bad mapping is a visible, fixable thing (see plan).
    taxonomy_node: Optional[str] = Field(default=None, index=True)


class Drill(SQLModel, table=True):
    """A generated practice drill grounded in a specific question, targeting one weakness (FR4)."""

    id: Optional[int] = Field(default=None, primary_key=True)
    taxonomy_node: str = Field(index=True)
    source_question_id: Optional[int] = Field(default=None, foreign_key="question.id")
    source_debrief_id: Optional[int] = Field(default=None, foreign_key="debrief.id")

    prompt: str
    follow_up_probe: Optional[str] = None
    status: str = Field(default="open")  # open | done

    created_at: datetime = Field(default_factory=datetime.utcnow)
    completed_at: Optional[datetime] = None
