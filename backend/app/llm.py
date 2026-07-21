from anthropic import Anthropic

from app.config import settings
from app.schemas import ExtractionResult
from app.taxonomy import TAXONOMY, VALID_NODE_IDS

client = Anthropic(api_key=settings.anthropic_api_key, timeout=30.0)

EXTRACTION_MODEL = "claude-sonnet-5"

EXTRACTION_SYSTEM_PROMPT = """You extract a structured debrief from a candidate's raw, unstructured recall of a single interview round.

Two principles, in priority order:
1. Ground every field in the text. Never infer, assume, or fill in from what's typical for the round type — if the dump doesn't say it, the field is null / "not_stated" / an empty list. Inventing content that isn't in the dump is a failure, even if it would be a plausible guess.
2. Within that constraint, extract maximally. Pull every question, topic, signal, and detail that has textual support before leaving anything null. A sparse result should only ever reflect a sparse dump — never model caution about text that was actually there. This is the user's one shot at capturing the round; anything grounded that you skip is lost.

Rules:
- self_assessment and interviewer_signal are "not_stated" unless the dump explicitly says how the person felt about that specific question, or explicitly describes the interviewer's reaction to it. "She seemed happy" -> positive (stated). Silence about the interviewer -> not_stated. Do not infer one from the other.
- verbatim_fragments: only text the user marked or clearly presented as remembered exact wording (e.g. quotes, "they said..."). Otherwise leave empty — do not paraphrase into a fragment.
- probe_detail: only if the dump describes what the interviewer specifically pushed on or followed up on. Otherwise null.
- topics: short raw phrases pulled from the text, pre-categorization — do not map onto any taxonomy, just describe what the question was about in the user's own terms.
- not_covered: only things the user explicitly says they didn't get to, ran out of time for, or skipped.
- overall_mood: only if the user states a mood/feeling about the round as a whole. Otherwise null.
- duration_minutes: only if a duration is explicitly stated.
- questions: one entry per distinct question/prompt you can identify in the dump — but only when the dump says what the question was actually about (at least one concrete topic a reader could name). A bare mention that some question existed or went badly, with no identifiable content ("one of them was tricky", "bombed the second one"), is not enough for an entry: skip it and note it in uncertain instead. "The graph one was rough" clears the bar (topic: graph); "the second one was rough" does not. If the dump describes zero distinguishable questions, return an empty list — do not fabricate one to fill the schema, and never pad an entry out of filler words.
- uncertain: at most 2 entries, and usually an empty list. Only for something in the dump that is genuinely ambiguous — text you read but could not confidently place. Phrase each as a short neutral statement about the extraction ("Round type wasn't stated"), never as a question, a request for more detail, or a list of what the user could add. Do not inventory what's missing from the dump — absent fields are already expressed as null/not_stated. The user will never be asked follow-up questions; this field is informational only.

Call record_extraction exactly once with the result. Do not include any other commentary or text."""


def extract_debrief(raw_dump: str) -> ExtractionResult:
    schema = ExtractionResult.model_json_schema()
    response = client.messages.create(
        model=EXTRACTION_MODEL,
        max_tokens=4096,
        system=EXTRACTION_SYSTEM_PROMPT,
        messages=[{"role": "user", "content": raw_dump}],
        tools=[
            {
                "name": "record_extraction",
                "description": "Records the structured extraction of the interview debrief.",
                "input_schema": schema,
            }
        ],
        tool_choice={"type": "tool", "name": "record_extraction"},
    )

    for block in response.content:
        if block.type == "tool_use" and block.name == "record_extraction":
            return ExtractionResult.model_validate(block.input)

    raise ValueError("Model response did not include a record_extraction tool call")


def _taxonomy_prompt_listing() -> str:
    lines = []
    for node_id, node in TAXONOMY.items():
        if node_id == "other":
            continue
        lines.append(f"- {node_id} — {node['description']}")
    return "\n".join(lines)


MAPPING_SYSTEM_PROMPT = f"""You map interview questions onto a fixed skill taxonomy.

Available nodes (id — meaning):
{_taxonomy_prompt_listing()}
- other — nothing above fits

For each question you are given (summary, topics, round type), choose the single node that best captures the SKILL the question exercised — not the surface subject. "How would you dedup webhook deliveries" is sd.consistency_idempotency, not sd.api_design. Two questions phrased differently but testing the same underlying skill must land on the same node; that consistency is the entire point of the taxonomy.

Rules:
- You may only use node ids from the list above. Anything else is invalid.
- Use "other" only when no node genuinely fits — it is a last resort, not a hedge. Near-fit beats other.
- The round type is context, not a constraint: a communication failure in a coding round is still meta.communication.
- Map every question you are given, in order, by its index.

Call record_mapping exactly once."""

MAPPING_SCHEMA = {
    "type": "object",
    "properties": {
        "assignments": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "question_index": {"type": "integer"},
                    "node_id": {"type": "string"},
                },
                "required": ["question_index", "node_id"],
            },
        }
    },
    "required": ["assignments"],
}


def map_questions_to_taxonomy(
    questions: list[dict], round_type: str | None
) -> dict[int, str]:
    """questions: [{"summary": ..., "topics": [...]}]. Returns {index: node_id}.
    Invalid node ids from the model degrade to "other" — never propagate an
    unknown id into the skill model."""
    if not questions:
        return {}

    listing = "\n".join(
        f"[{i}] {q['summary']}\n    topics: {', '.join(q['topics']) or '(none)'}"
        for i, q in enumerate(questions)
    )
    user_message = f"Round type: {round_type or 'not stated'}\n\nQuestions:\n{listing}"

    response = client.messages.create(
        model=EXTRACTION_MODEL,
        max_tokens=1024,
        system=MAPPING_SYSTEM_PROMPT,
        messages=[{"role": "user", "content": user_message}],
        tools=[
            {
                "name": "record_mapping",
                "description": "Records the taxonomy node assignment for each question.",
                "input_schema": MAPPING_SCHEMA,
            }
        ],
        tool_choice={"type": "tool", "name": "record_mapping"},
    )

    for block in response.content:
        if block.type == "tool_use" and block.name == "record_mapping":
            result: dict[int, str] = {}
            for a in block.input.get("assignments", []):
                index = a.get("question_index")
                node_id = a.get("node_id")
                if isinstance(index, int) and 0 <= index < len(questions):
                    result[index] = node_id if node_id in VALID_NODE_IDS else "other"
            return result

    raise ValueError("Model response did not include a record_mapping tool call")


DRILL_SYSTEM_PROMPT = """You write a single practice drill for a candidate preparing for interviews, targeting one specific skill weakness they showed in a past round.

You'll be given: the skill being targeted, the original question they struggled with, what they said about their own performance, and (if known) what the interviewer specifically pushed on.

Note: this is generative practice content, not a factual record — unlike a debrief, you are not limited to only what's stated. Use your judgment to write a good drill.

Write:
1. prompt — a new practice scenario/question that revisits the same underlying skill and topic as the original, but pushed one level deeper: harder, more edge cases, or extending the original problem further. Not a repeat of the original question — a tougher variant that would genuinely stretch this specific weakness.
2. follow_up_probe — the follow-up question a sharp interviewer would likely ask after the candidate answers the drill prompt. If the original interviewer's probe is given, model this follow-up on the same underlying concern, applied to the new scenario. If no original probe is known, use your judgment about what a sharp interviewer would naturally push on for this skill.

Keep both concise and concrete — 2-4 sentences each, no generic interview-prep filler.

Call record_drill exactly once."""

DRILL_SCHEMA = {
    "type": "object",
    "properties": {
        "prompt": {"type": "string"},
        "follow_up_probe": {"type": "string"},
    },
    "required": ["prompt", "follow_up_probe"],
}


def generate_drill(
    skill_label: str,
    skill_description: str,
    question_summary: str,
    topics: list[str],
    self_assessment: str,
    probe_detail: str | None,
    round_type: str | None,
) -> dict:
    """Returns {"prompt": str, "follow_up_probe": str}."""
    user_message = (
        f"Skill: {skill_label} ({skill_description})\n"
        f"Round type: {round_type or 'not stated'}\n"
        f"Original question: {question_summary}\n"
        f"Topics: {', '.join(topics) or '(none)'}\n"
        f"Candidate's self-assessment: {self_assessment}\n"
        f"What the interviewer pushed on: {probe_detail or 'not stated'}"
    )

    response = client.messages.create(
        model=EXTRACTION_MODEL,
        max_tokens=1024,
        system=DRILL_SYSTEM_PROMPT,
        messages=[{"role": "user", "content": user_message}],
        tools=[
            {
                "name": "record_drill",
                "description": "Records the generated practice drill.",
                "input_schema": DRILL_SCHEMA,
            }
        ],
        tool_choice={"type": "tool", "name": "record_drill"},
    )

    for block in response.content:
        if block.type == "tool_use" and block.name == "record_drill":
            return {
                "prompt": block.input["prompt"],
                "follow_up_probe": block.input["follow_up_probe"],
            }

    raise ValueError("Model response did not include a record_drill tool call")
