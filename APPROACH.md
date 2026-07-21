# APPROACH.md — NextRound

> Live URL: [add deployment link]
> Video: see video.md

## What I built and why I picked this problem

NextRound is an interview coach built around a simple thesis: notetakers optimize recall, but what a candidate actually needs is improvement. After every interview round, you dump 30 seconds of unstructured recall into the app. NextRound extracts a structured debrief, updates a per-skill competency model across all your rounds and companies, and generates practice drills grounded in the specific questions you fumbled — pushed one level deeper, with the follow-up probe the interviewer actually used.

I picked this because it is a real problem in my life lately, not hypothetically. I am mid-cycle across several companies, and I kept noticing the same failure: recall of a round decays within hours, my raw notes were unstructured and never revisited, and the same weaknesses kept reappearing across companies without me connecting them. The product's real job is minimizing time-to-capture and then doing the structural work — mapping messy free text onto a skill taxonomy and updating beliefs over time — that I would never do manually after a draining onsite.

Every feature had to pass one test: does it change the next round, or just describe the last one? Anything that only helped recall was cut or deprioritized.

Given the environment in current tech industry, I feel this would be very useful to everyone in indistry to prepare best for their next interviews.

## Key decisions and tradeoffs

**Text-first capture, voice deferred.** Voice is the better capture experience, but transcription adds an integration and a new failure surface. A single text box gets the core loop working and keeps the demo honest. Tradeoff: slightly higher capture friction in v1.

**Editable extraction rather than full automation.** The model's structured debrief is a draft the user corrects before saving, and the corrected version is what feeds the skill model. The model will get things wrong; making the human the last step means a wrong extraction is a ten-second fix rather than corrupted downstream data.

**Grounded extraction over complete extraction.** Any field the model cannot ground in the dump is explicitly marked "not stated" — never inferred. A vague one-line dump produces a sparse but honest debrief rather than a confabulated one. This was the failure mode I designed around from the start: the moment the app invents a question you were never asked, trust is gone.

**Fixed skill taxonomy over open-ended tags.** Cross-round pattern detection only works if "idempotency question at Stripe" and "dedup question at Plaid" land on the same taxonomy node. A fixed taxonomy trades flexibility for consistency; open tagging would fragment the signal the whole product depends on.

**Single-user, local persistence, no auth.** This is a tool I built to use myself during this cycle. Auth and multi-tenancy add nothing to the core loop and would have eaten hours.

**Cut line at practice generation.** The shipped slice is capture → editable extraction → skill model with pattern callouts → grounded drill generation. That is the full loop, demoable end to end. Pre-round briefing and calibration are designed but not built (see below).

**A minimum-input gate at capture, not a follow-up interrogation after extraction.** Once extraction was live, a bad pattern showed up fast: dumps with real signal would honestly come back with several fields `not_stated` (per FR2.2's grounding rule), and the review screen — however accurately it labeled those gaps — started to feel like the app was cross-examining the user for more detail every time. That's the opposite of the product's thesis (minimize time-to-capture). The fix isn't to relax grounding, that rule doesn't bend — it's to stop truly-thin dumps ("went well") before they ever reach the model, with a lightweight minimum-length nudge at capture (FR1.4), and otherwise let the review screen show whatever could honestly be extracted without treating gaps as something owed. Tradeoff: any fixed length cutoff is a blunt instrument — it'll occasionally block a terse-but-complete dump or admit a padded-but-empty one. The direction (nudge once, upfront, never twice) is the part that matters more than the exact number.

## What I intentionally left out

Auth and multi-user support. Calendar or email integration to auto-detect interviews. Any "chat with your debriefs" panel — the brief warns against chat bolted on, and it fails the improvement test. Mock-interview mode, which is a different product and a scope killer. Voice capture, per the tradeoff above. Pre-round briefing and self-prediction calibration, which are the most distinctive features on the roadmap but need multiple rounds of data to shine and were the right thing to sacrifice for a polished core loop.

## What breaks first under pressure

**Sparse data makes the skill model noisy.** With one or two debriefs, per-skill scores are barely better than the raw notes, and a confidence indicator only partially mitigates that. The product's value compounds with usage; the first session undersells it.

**Taxonomy mapping is the weakest model call.** Two dumps describing the same underlying weakness in different words must land on the same node. When the mapping misses, a pattern silently fails to surface — a false negative the user never sees. More debriefs and a tighter taxonomy help; an eval set of real dumps is the proper fix.

**Vague dumps degrade the whole chain.** The extraction handles them honestly ("not stated"), but honest-and-empty debriefs feed an empty skill model. v1's mitigation is deliberately light: the FR1.4 minimum-length gate catches true zero-signal dumps ("went well") before they reach extraction, without turning capture into a multi-question follow-up flow — the moment capture feels like a form, the time-to-capture thesis breaks, so a dump that clears the gate is never asked for more.

**Latency stacking.** Extraction plus taxonomy mapping plus drill generation are separate model calls. Each is fast enough alone; a slow provider day makes the save-debrief moment feel heavy. Streaming the extraction into the edit view is the mitigation I would do first.

## What I'd build next

**Pre-round briefing and calibration.** Before a round, the app predicts what is likely to come up and asks for a self-rating; the debrief then confirms or denies both. Over time it can show where your self-assessment diverges from outcomes — the most coach-like and least notetaker-like feature in the design, and the first thing I would ship with another day.

**Answer retros.** Retell a fumbled answer and get it critiqued against what a strong answer looks like, converting a bad round into a rep.

**Spaced resurfacing keyed to the interview calendar.** A weakness flagged three weeks ago resurfaces the night before the next round of that type, with a 15-minute drill attached — timing tied to when it matters, not a generic review schedule.

**Voice capture,** to take capture friction to near zero, which the decay insight says is where the leverage is.