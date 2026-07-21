# SPEC.md — NextRound

An interview coach that turns post-round brain-dumps into a living model of your strengths and weaknesses, then drills you on exactly what you fumbled.

**Product thesis:** Notetakers optimize recall; NextRound optimizes improvement. Every feature must pass the test: *does it change the next round, or just describe the last one?*

**Core insight:** Recall of an interview decays within hours. The product's first job is minimizing time-to-capture; everything downstream is only as good as that.

---

## Scope

**v1 (this build):** FR1–FR4 + FR6 — the full core loop: capture → editable extraction → skill model with pattern callouts → grounded drill generation. Single user, no auth.

**Out of scope (documented in APPROACH.md):** auth/multi-user, calendar/email integration, chat interface, mock-interview mode, voice capture, pre-round briefing and calibration (FR5 — stretch only).

---

## Functional Requirements

### FR1 — Capture
- **FR1.1** User can create a debrief entry with a single free-text brain-dump. Only required metadata: company and round type, both suggestible from past entries.
- **FR1.2** Capture screen is reachable in one tap/click from home. No other fields block saving.
- **FR1.3** *(Stretch)* Voice input transcribed to text before extraction.
- **FR1.4** Save is gated on a minimum dump length (~25 words / ~150-200 characters, tunable). Below that, the save button stays disabled and the UI nudges for more detail, inline, before the dump is ever sent to the model. This is the only place the product asks for more input — see FR2.5.

### FR2 — Extraction
- **FR2.1** System extracts from the dump: questions asked, per-question self-assessed performance, interviewer signals, topics touched, things not covered.
- **FR2.2** Every field the model cannot ground in the dump is explicitly `null` / marked "not stated" — never inferred or invented. **This is the load-bearing requirement; violations are bugs.**
- **FR2.3** User can edit any extracted field before saving. The corrected version is what feeds all downstream features.
- **FR2.4** Extraction returns a valid object conforming to the schema below even on vague or one-line input — graceful degradation (sparse but honest), never an error or confabulation.
- **FR2.5** The review screen never treats null/`not_stated` fields or `uncertain` entries as something the user owes an answer to. They render as plain, editable, informational — not a follow-up form. FR1.4's capture gate is the only friction the product adds; once a dump is saved, extraction shows whatever could honestly be grounded and stops there. Asking for more, twice, is worse than a sparse debrief.

### FR3 — Skill model
- **FR3.1** Extracted topics map onto the fixed skill taxonomy below. The mapper may only choose existing node IDs; if nothing fits, it assigns `other` with the free-text topic preserved.
- **FR3.2** Each debrief updates per-skill scores. Each skill exposes: current level, trend direction, confidence (number of supporting data points).
- **FR3.3** The home screen IS the skill model — weaknesses ranked first, each linking back to the debrief evidence behind its score.
- **FR3.4** The same weakness appearing across ≥2 rounds (any company) is surfaced as an explicit pattern callout.

### FR4 — Practice generation
- **FR4.1** From any flagged weakness, user can generate a drill grounded in the specific question/scenario they struggled with, pushed one level deeper.
- **FR4.2** Drills include the likely follow-up probe, conditioned on what the interviewer actually pushed on per the debrief.
- **FR4.3** Drills are saved and markable as done; completion feeds back into the skill model.

### FR5 — Pre-round briefing *(stretch — first item on "what I'd build next" if cut)*
- **FR5.1** Given an upcoming round (company + type): one-pager with relevant open weaknesses, prior questions at that company, one 15-minute drill.
- **FR5.2** Pre-round self-prediction ("how will this go, 1–10?") stored for later calibration against the debrief.

### FR6 — Persistence & scope
- **FR6.1** All data persists in a single-user local store (SQLite or equivalent). No auth.
- **FR6.2** Debriefs, skill scores, and drills exportable as markdown.

---

## Non-Functional Requirements

- **NFR1** Extraction completes in ≤ ~10s with a visible progress state; stream into the edit view if feasible.
- **NFR2** A garbage or short-but-above-the-FR1.4-minimum dump produces a sparse-but-honest debrief, never a crash or invented content.
- **NFR3** Runs in a fresh Linux container: `docker compose up` brings up the whole app; `.env` holds `ANTHROPIC_API_KEY`.
- **NFR4** Model errors (timeout, malformed JSON, rate limit) surface as a retry affordance; the user's raw dump is never lost.

---

## Extraction Schema (contract for FR2)

The extraction model must return exactly this JSON shape. `null` means "not stated in the dump."

```json
{
  "company": "string | null",
  "round_type": "coding | system_design | behavioral | product_collab | hiring_manager | other | null",
  "duration_minutes": "number | null",
  "questions": [
    {
      "summary": "string — the question as recalled",
      "verbatim_fragments": ["string — exact phrases the user recalled, if any"],
      "self_assessment": "strong | okay | weak | not_stated",
      "interviewer_signal": "positive | neutral | probing | negative | not_stated",
      "probe_detail": "string | null — what the interviewer pushed on, if stated",
      "topics": ["string — raw topic phrases, pre-taxonomy"]
    }
  ],
  "not_covered": ["string — things the user said they didn't get to"],
  "overall_mood": "string | null — only if explicitly stated",
  "uncertain": ["string — fields the model flagged as ambiguous for user review"]
}
```

Rules for the extraction prompt:
1. Never populate a field from inference. "She seemed happy" → `interviewer_signal: positive` (stated). Silence about the interviewer → `not_stated`.
2. `verbatim_fragments` only for text the user marked as remembered wording; otherwise empty.
3. Vague dump → most fields null, `uncertain` explains what was ambiguous.

## Skill Taxonomy (contract for FR3)

Fixed node IDs. The mapper chooses from this list only.

```
system_design:
  sd.requirements_scoping    — clarifying scope, constraints, back-of-envelope
  sd.capacity_estimation     — sizing, QPS, storage math
  sd.data_modeling           — schemas, partitioning, indexing
  sd.consistency_idempotency — dedup, idempotency, exactly-once, ordering
  sd.failure_handling        — retries, timeouts, degradation, DR
  sd.scaling_tradeoffs       — caching, sharding, queueing, CAP tradeoffs
  sd.api_design              — interface shape, versioning, webhook vs poll
  sd.time_management         — pacing, covering the full problem

coding:
  code.algorithms            — DS&A problem solving
  code.debugging             — bug-squash, reading unfamiliar code
  code.code_quality          — structure, naming, tests under time pressure
  code.time_management       — pacing, finishing

behavioral:
  beh.conflict               — disagreement, pushback stories
  beh.leadership_influence   — driving outcomes without authority
  beh.failure_learning       — mistakes, what changed after
  beh.collaboration          — cross-functional work, PM/design partnership
  beh.story_structure        — STAR discipline, concision, rambling

meta:
  meta.communication         — thinking aloud, checking in, clarity
  meta.question_asking       — clarifying questions, requirements probing
  other                      — unmapped; preserve raw topic text
```

Scoring: each debrief contributes evidence per node (weak = −, okay = 0, strong = +). Score = recency-weighted aggregate; confidence = count of contributing debriefs; trend = sign of last-2 vs prior. Exact formula is an implementation choice — simplicity beats cleverness at this data volume.

---

## Test Cases (minimum)

1. **Detailed dump** (multi-question, mixed signals) → full extraction, correct taxonomy mapping.
2. **Vague dump** ("It went okay, I think — the graph one was rough and I fumbled through it without really explaining my approach well, and honestly I can't remember much else about how the rest of the round went or what else they asked, just kind of a blur at this point.") → clears the FR1.4 minimum, sparse extraction, `uncertain` populated, nothing invented.
3. **Short low-detail dump** (e.g. "The coding round didn't go great overall, I was pretty nervous the whole time and I don't think I explained my thinking very clearly, but I honestly don't remember the specifics of what was actually asked at this point.") → clears the FR1.4 minimum, valid schema, nearly all null, reviewed without any follow-up prompt beyond the normal editable form.
4. **Sub-minimum dump** ("went well") → blocked at capture (FR1.4), never reaches the model, inline nudge for more detail.
5. **Repeat weakness across two companies** → pattern callout fires on the shared node.
6. **Drill generation from a probed weakness** → drill references the original scenario and includes the follow-up.

---

## Open questions (decide during planning, not silently)

- Stack: to be proposed in the planning session and challenged there — optimize for one-day shipping and NFR3.
- Extraction + mapping in one model call or two (latency vs prompt complexity).
- Where user edits to the debrief override or retrain the taxonomy mapping.