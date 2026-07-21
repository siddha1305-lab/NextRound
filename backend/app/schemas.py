from datetime import datetime
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, Field


class RoundType(str, Enum):
    """Matches SPEC.md's extraction schema `round_type` enum exactly, so a
    capture-time choice and an extraction-time value are always comparable."""

    coding = "coding"
    system_design = "system_design"
    behavioral = "behavioral"
    product_collab = "product_collab"
    hiring_manager = "hiring_manager"
    other = "other"


class DebriefCreate(BaseModel):
    # Backstop for FR1.4's capture-time minimum (~25 words / ~150-200 chars) — the
    # frontend is the real UX gate; this just protects against a direct API call.
    raw_dump: str = Field(min_length=150)
    company: str = Field(min_length=1)
    round_type: RoundType


class DebriefRead(BaseModel):
    id: int
    raw_dump: str
    company: Optional[str]
    round_type: Optional[str]
    duration_minutes: Optional[int]
    overall_mood: Optional[str]
    not_covered: List[str]
    uncertain: List[str]
    extraction_status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class SuggestionsRead(BaseModel):
    companies: List[str]
    round_types: List[str]


class SelfAssessment(str, Enum):
    strong = "strong"
    okay = "okay"
    weak = "weak"
    not_stated = "not_stated"


class InterviewerSignal(str, Enum):
    positive = "positive"
    neutral = "neutral"
    probing = "probing"
    negative = "negative"
    not_stated = "not_stated"


class ExtractedQuestion(BaseModel):
    """One question, shaped exactly like SPEC.md's extraction contract."""

    summary: str
    verbatim_fragments: List[str] = Field(default_factory=list)
    self_assessment: SelfAssessment
    interviewer_signal: InterviewerSignal
    probe_detail: Optional[str] = None
    topics: List[str] = Field(default_factory=list)


class ExtractionResult(BaseModel):
    """The exact JSON shape the extraction model call must return (FR2 contract).
    company/round_type are part of the contract for schema fidelity, but the
    already-captured (M1) values on the Debrief are what's actually kept."""

    company: Optional[str] = None
    round_type: Optional[RoundType] = None
    duration_minutes: Optional[int] = None
    questions: List[ExtractedQuestion] = Field(default_factory=list)
    not_covered: List[str] = Field(default_factory=list)
    overall_mood: Optional[str] = None
    uncertain: List[str] = Field(default_factory=list)


class DebriefCorrection(BaseModel):
    """The user-edited extraction, submitted to persist as the debrief's source of truth (FR2.3)."""

    duration_minutes: Optional[int] = None
    overall_mood: Optional[str] = None
    not_covered: List[str] = Field(default_factory=list)
    uncertain: List[str] = Field(default_factory=list)
    questions: List[ExtractedQuestion] = Field(default_factory=list)


class QuestionRead(BaseModel):
    id: int
    order_index: int
    summary: str
    verbatim_fragments: List[str]
    self_assessment: str
    interviewer_signal: str
    probe_detail: Optional[str]
    topics_raw: List[str]
    taxonomy_node: Optional[str]

    model_config = {"from_attributes": True}
