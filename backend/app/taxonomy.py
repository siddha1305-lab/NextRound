"""Fixed skill taxonomy — the contract for FR3. The mapper may only choose these node IDs."""

TAXONOMY: dict[str, dict[str, str]] = {
    "sd.requirements_scoping": {
        "category": "system_design",
        "label": "Requirements scoping",
        "description": "clarifying scope, constraints, back-of-envelope",
    },
    "sd.capacity_estimation": {
        "category": "system_design",
        "label": "Capacity estimation",
        "description": "sizing, QPS, storage math",
    },
    "sd.data_modeling": {
        "category": "system_design",
        "label": "Data modeling",
        "description": "schemas, partitioning, indexing",
    },
    "sd.consistency_idempotency": {
        "category": "system_design",
        "label": "Consistency & idempotency",
        "description": "dedup, idempotency, exactly-once, ordering",
    },
    "sd.failure_handling": {
        "category": "system_design",
        "label": "Failure handling",
        "description": "retries, timeouts, degradation, DR",
    },
    "sd.scaling_tradeoffs": {
        "category": "system_design",
        "label": "Scaling tradeoffs",
        "description": "caching, sharding, queueing, CAP tradeoffs",
    },
    "sd.api_design": {
        "category": "system_design",
        "label": "API design",
        "description": "interface shape, versioning, webhook vs poll",
    },
    "sd.time_management": {
        "category": "system_design",
        "label": "Time management (design)",
        "description": "pacing, covering the full problem",
    },
    "code.algorithms": {
        "category": "coding",
        "label": "Algorithms",
        "description": "DS&A problem solving",
    },
    "code.debugging": {
        "category": "coding",
        "label": "Debugging",
        "description": "bug-squash, reading unfamiliar code",
    },
    "code.code_quality": {
        "category": "coding",
        "label": "Code quality",
        "description": "structure, naming, tests under time pressure",
    },
    "code.time_management": {
        "category": "coding",
        "label": "Time management (coding)",
        "description": "pacing, finishing",
    },
    "beh.conflict": {
        "category": "behavioral",
        "label": "Conflict",
        "description": "disagreement, pushback stories",
    },
    "beh.leadership_influence": {
        "category": "behavioral",
        "label": "Leadership & influence",
        "description": "driving outcomes without authority",
    },
    "beh.failure_learning": {
        "category": "behavioral",
        "label": "Failure & learning",
        "description": "mistakes, what changed after",
    },
    "beh.collaboration": {
        "category": "behavioral",
        "label": "Collaboration",
        "description": "cross-functional work, PM/design partnership",
    },
    "beh.story_structure": {
        "category": "behavioral",
        "label": "Story structure",
        "description": "STAR discipline, concision, rambling",
    },
    "meta.communication": {
        "category": "meta",
        "label": "Communication",
        "description": "thinking aloud, checking in, clarity",
    },
    "meta.question_asking": {
        "category": "meta",
        "label": "Question asking",
        "description": "clarifying questions, requirements probing",
    },
    "other": {
        "category": "other",
        "label": "Other",
        "description": "unmapped; preserve raw topic text",
    },
}

VALID_NODE_IDS = set(TAXONOMY.keys())
