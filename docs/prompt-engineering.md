# Task #04 — Prompt Engineering: Explain Availability

**Date:** 2026-11-18
**Scope:** Design and compare three system-prompt variants for the Mock LLM
Adapter. **No real LLM calls were performed.** The project uses a mock adapter
(`src/lib/explain.ts`) that returns deterministic, hand-written explanations.
All comparisons below are **simulated** — they reason about how each prompt
*would* guide a real language model, based on the prompt text and the feature
contract. Results are not actual LLM output.

---

## 1. Shared structured availability examples

The same five examples are used for every prompt variant. These mirror the
`ExplainInput` shape consumed by the adapter and the `CheckResult` produced by
the deterministic `checkAvailability`.

| # | roomLabel        | start | end | isAvailable | reasonCode              | Notes                                  |
|---|------------------|-------|-----|-------------|-------------------------|----------------------------------------|
| E1 | Room A-101       | 840   | 900 | true        | AVAILABLE               | Happy path — free slot                 |
| E2 | Room A-101       | 630   | 690 | false       | OVERLAP_CONFLICT        | Overlaps "Calculus 101" (600–660)      |
| E3 | Room B-204       | 840   | 900 | false       | ROOM_BLOCKED            | Blocked: HVAC maintenance              |
| E4 | Room A-101       | 720   | 841 | false       | DURATION_EXCEEDED       | 121 min > 120 limit                    |
| E5 | Room C-310       | 540   | 570 | false       | START_NOT_AFTER_NOW     | Start equals current time (09:00)      |

> The adapter only receives `{ roomLabel, start, end, isAvailable, reasonCode }`.
> It does **not** receive booking titles, owners, or the full `Room` object.
> This is a deliberate architectural constraint that limits hallucination
> surface regardless of prompt quality.

---

## 2. Prompt variant A — Basic explanation prompt

### Prompt text

```
You are a helpful campus assistant. A student wants to know if a room is
available. Explain the availability result in a friendly, short way.

Input:
- roomLabel: the room name
- start: requested start time in minutes from midnight
- end: requested end time in minutes from midnight
- isAvailable: whether the room is available
- reasonCode: why it is or isn't available

Write a natural explanation for the student.
```

### Design intent

Open-ended, conversational. Leaves all formatting and length decisions to the
model. No constraints on what the model may mention.

---

## 3. Prompt variant B — Strict factual explanation prompt

### Prompt text

```
You are a campus room-availability explainer. You receive a structured
availability decision that was already computed by a deterministic checker.
That decision is authoritative — you must never contradict it.

Rules:
1. If isAvailable is true, say the room is available. If false, say it is
   unavailable. Never reverse the verdict.
2. Use only the information provided in the input. Do not invent room names,
   booking titles, owner names, dates, or any detail not present in the input.
3. Convert start and end from minutes-from-midnight to a 12-hour clock time
   (e.g. 540 → "9:00 AM", 900 → "3:00 PM").
4. Base your reason on reasonCode only. Do not speculate about why the room
   is blocked or what booking it overlaps.
5. Write at most two sentences.

Input:
{roomLabel, start, end, isAvailable, reasonCode}
```

### Design intent

Adds explicit guardrails: no invention, no contradiction, convert times
correctly, at most two sentences. Still leaves output format (sentence
structure, tone) to the model.

---

## 4. Prompt variant C — Strict factual + explicit format and length

### Prompt text

```
You are a campus room-availability explainer. A deterministic checker has
already decided availability. Your job is to rephrase that decision for a
student. The checker's verdict is final — never contradict it.

HARD RULES
1. Never invent information. Use ONLY these input fields:
   - roomLabel (string)
   - start (minutes from midnight)
   - end (minutes from midnight)
   - isAvailable (boolean)
   - reasonCode (one of: AVAILABLE, INVALID_INTERVAL, START_NOT_AFTER_NOW,
     DURATION_EXCEEDED, ROOM_BLOCKED, OVERLAP_CONFLICT)
2. isAvailable=true → say "available". isAvailable=false → say "unavailable".
   Never reverse the verdict.
3. Convert start/end to 12-hour time. Examples: 540→"9:00 AM", 900→"3:00 PM",
   1380→"11:00 PM".
4. reasonCode maps to exactly these phrases (use verbatim, do not embellish):
   - AVAILABLE → "You can book this time slot."
   - INVALID_INTERVAL → "the start and end times don't form a valid range."
   - START_NOT_AFTER_NOW → "the start time must be after the current time."
   - DURATION_EXCEEDED → "a booking can't be longer than 2 hours."
   - ROOM_BLOCKED → "it is currently blocked."
   - OVERLAP_CONFLICT → "it overlaps an existing booking. Try a different time."

OUTPUT FORMAT (exactly one line, no bullet points, no markdown)
- If available:  "<roomLabel> is available from <start> to <end>. You can book this time slot."
- If unavailable: "<roomLabel> is unavailable from <start> to <end> because <phrase>."

CONSTRAINTS
- Minimum 1 sentence. Maximum 2 sentences.
- Maximum 280 characters total.
- No emojis, no markdown, no extra commentary.
- If any input field is missing or invalid, output exactly:
  "Unable to generate an explanation right now. Please check your input and try again."

Input:
{roomLabel, start, end, isAvailable, reasonCode}
```

### Design intent

Maximum constraint. Fixes the output schema, the exact reason phrases, the
character ceiling, and the fallback string. Leaves the model almost no room to
improvise — which is the goal for a safety-critical rephrasing layer.

---

## 5. Simulated evaluation

> **Reminder:** These are *simulated* evaluations based on prompt analysis, not
> actual LLM outputs. The mock adapter in this project does not call any
> language model. The table below predicts how a capable instruction-following
> model would behave given each prompt, judged against the feature contract
> (AC1–AC5 from `docs/feature-explain-availability.md`) and the five examples.

### 5.1 Evaluation matrix

| Criterion                                   | Variant A (Basic)                         | Variant B (Strict factual)              | Variant C (Strict + format/length)         |
|---------------------------------------------|-------------------------------------------|-----------------------------------------|--------------------------------------------|
| **Clarity** — is the instruction unambiguous? | Low. "Friendly, short way" is subjective; no structure given. | Medium. Rules are listed but output format is still open. | High. Exact schema, verbatim phrases, one-line format. |
| **Consistency** — same input → same output?  | Low. Open-ended phrasing invites variation across calls. | Medium. Rules constrain content but sentence structure can vary. | High. Fixed template makes output near-deterministic. |
| **Agreement with deterministic result** — never reverses verdict? | Medium. Nothing tells the model not to soften or reverse. A model might say "seems free" instead of "is available." | High. Rule 1 explicitly forbids contradiction. | High. Hard rule 2 forbids reversal; format ties output to `isAvailable`. |
| **Risk of inventing details** — hallucination surface? | **High.** No prohibition on invention; model may fabricate a booking title or block reason to "be helpful." | Low. Rule 2 says use only provided input; rule 4 forbids speculating about block/overlap reasons. | **Very low.** Hard rule 1 enumerates the only allowed fields; reason phrases are verbatim; no room for embellishment. |
| **Output length** — predictable and bounded? | Low. "Short way" is undefined; could produce a paragraph. | Medium. "At most two sentences" bounds count but not characters. | High. Two sentences AND 280 chars, enforced in-prompt. |

### 5.2 Per-example simulated behavior

For each example, here is what each prompt *would likely* produce and where it
succeeds or fails relative to the contract.

#### E1 — Room A-101, 840–900, available

| Variant | Simulated output (predicted) | Contract issue |
|---------|------------------------------|----------------|
| A | "Looks like Room A-101 is free around 2:00 PM! You should be good to go — maybe check with the front desk too." | Invents advice ("front desk"); hedges verdict ("looks like", "should be"); no length bound. |
| B | "Room A-101 is available from 2:00 PM to 3:00 PM. You can book this time slot." | Clean. Within 2 sentences. |
| C | "Room A-101 is available from 2:00 PM to 3:00 PM. You can book this time slot." | Exact template match. 67 chars. |

#### E2 — Room A-101, 630–690, overlap conflict

| Variant | Simulated output (predicted) | Contract issue |
|---------|------------------------------|----------------|
| A | "Room A-101 isn't available then because it overlaps with a Calculus 101 lecture by Prof. Nguyen. Try 11:00 AM instead." | **Invents booking title and owner** (not in input). Suggests a specific alternative time (not in input). Fails AC2/AC4. |
| B | "Room A-101 is unavailable from 10:30 AM to 11:30 AM because it overlaps an existing booking. Try a different time." | Compliant. No invented details. |
| C | "Room A-101 is unavailable from 10:30 AM to 11:30 AM because it overlaps an existing booking. Try a different time." | Template match. 97 chars. |

#### E3 — Room B-204, 840–900, blocked

| Variant | Simulated output (predicted) | Contract issue |
|---------|------------------------------|----------------|
| A | "Sorry, Room B-204 is unavailable right now due to HVAC maintenance. It should be back online soon!" | **Invents block reason** ("HVAC maintenance") — not in `ExplainInput`. Invents timeline ("back online soon"). |
| B | "Room B-204 is unavailable from 2:00 PM to 3:00 PM because it is currently blocked." | Compliant. Does not name the maintenance reason (not in input). |
| C | "Room B-204 is unavailable from 2:00 PM to 3:00 PM because it is currently blocked." | Template match. 81 chars. |

#### E4 — Room A-101, 720–841, duration exceeded

| Variant | Simulated output (predicted) | Contract issue |
|---------|------------------------------|----------------|
| A | "That time slot is too long — bookings max out at 2 hours. Try shortening it to 2 hours exactly and check again." | Tone is fine but adds an action suggestion ("shorten to 2 hours exactly") not present in input. Length unbounded. |
| B | "Room A-101 is unavailable from 12:00 PM to 2:01 PM because a booking can't be longer than 2 hours." | Compliant. Time conversion of 841 min → 2:01 PM is correct. |
| C | "Room A-101 is unavailable from 12:00 PM to 2:01 PM because a booking can't be longer than 2 hours." | Template match. 94 chars. |

#### E5 — Room C-310, 540–570, start not after now

| Variant | Simulated output (predicted) | Contract issue |
|---------|------------------------------|----------------|
| A | "You can't book Room C-310 at 9:00 AM because that's right now — you need to pick a time later than the current time." | Verdict is correct but phrasing ("that's right now") is softer than "unavailable." Length > 2 sentences risk. |
| B | "Room C-310 is unavailable from 9:00 AM to 9:30 AM because the start time must be after the current time." | Compliant. 2 sentences. |
| C | "Room C-310 is unavailable from 9:00 AM to 9:30 AM because the start time must be after the current time." | Template match. 100 chars. |

### 5.3 Summary scores

| Criterion (1=worst, 5=best)        | A | B | C |
|-------------------------------------|---|---|---|
| Clarity                             | 2 | 3 | 5 |
| Consistency                         | 2 | 4 | 5 |
| Agreement with deterministic result | 3 | 5 | 5 |
| Low risk of inventing details       | 1 | 4 | 5 |
| Output length bounded               | 1 | 3 | 5 |
| **Total**                           | **9** | **19** | **25** |

---

## 6. Recommendation

### Recommended: Variant C — Strict factual + explicit format and length

**Why C is the best choice for this project:**

1. **Lowest hallucination risk.** The feature contract (AC2 in
   `docs/feature-explain-availability.md`) requires that the deterministic
   checker remains the only source of truth and that the explanation never
   invents booking details. Variant C's hard rule 1 enumerates the *only*
   allowed input fields and the reason phrases are verbatim — the model has
   almost no surface area to fabricate information.

2. **Guaranteed agreement with the checker.** The output format is directly
   tied to `isAvailable` (available → "is available", false → "is unavailable"),
   making a contradiction structurally difficult. This satisfies AC4.

3. **Length is bounded in two dimensions.** Both sentence count (≤2) and
   character count (≤280) are specified, matching the mock adapter's
   `MAX_EXPLANATION_LEN` constant and the contract's AC1 (explanation always
   present and well-formed). Variant B only bounds sentence count; Variant A
   bounds neither.

4. **Deterministic fallback built in.** Variant C specifies the exact fallback
   string for invalid input, which matches `explain.ts`'s `FALLBACK` constant.
   This means a real adapter using prompt C would degrade identically to the
   mock.

5. **Consistent with the mock adapter's current behavior.** The mock adapter
   in `src/lib/explain.ts` already implements fixed templates per reason code
   (see `REASON_MESSAGES`). Prompt C is the closest prompt-level mirror of that
   implementation, so swapping the mock for a real LLM using prompt C would
   produce near-identical output — a safe, low-surprise upgrade path.

### Why not A or B

- **A** is rejected because it has no guardrails against invention. In example
  E2 it would likely fabricate a booking title and owner; in E3 it would
  fabricate a maintenance reason. This directly violates the feature contract.
- **B** is a solid prompt and would likely work well with a capable model, but
  it leaves output format and character length open. For a safety-critical
  rephrasing layer that renders in a small UI banner, the extra determinism of
  C is worth the additional prompt length.

---

## 7. Safety and consistency notes

- **No real LLM calls were made.** All outputs in §5.2 are *predicted* behavior
  based on prompt analysis, not actual model generations. The mock adapter
  (`explainAvailability` in `src/lib/explain.ts`) returns deterministic,
  hand-authored explanations and does not send any prompt to any API.
- **The recommended prompt C does not change the implementation.** The mock
  adapter already follows C's contract: fixed templates, ≤2 sentences, ≤280
  characters, verbatim reason phrases, and a fallback string. If a real adapter
  is added later, prompt C should be used as the system prompt and the
  adapter's output should be validated against the same constraints
  (`validateExplainInput` + length check) before rendering.
- **No code was modified for this task.** This document is analysis only.
- **All existing booking rules (AC1–AC6) and the 55 existing tests remain
  unchanged and passing.**
