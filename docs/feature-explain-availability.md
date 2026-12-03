# Feature Specification — Explain Availability

**Task:** #02 — Define the Explain Availability feature
**User story:** *"As a student, I want a short explanation of room availability so I understand the decision."*
**Status:** Specification only. No code changes.
**Date:** 2026-11-18

---

## 1. Overview

The Explain Availability feature adds a short, student-friendly natural-language
explanation to the existing availability verdict. The deterministic availability
checker (`checkAvailability` in `src/lib/availability.ts`) remains the **only
source of truth** for the booking decision. The explainer layer translates the
structured `CheckResult` into a single human-readable sentence via a **Mock LLM
Adapter** — a pure, side-effect-free function that stands in for a future
language-model call and can be swapped without touching the checker or the UI.

### Design principles

1. **Deterministic checker is authoritative.** The explainer never re-evaluates
   AC1–AC6. It consumes the checker's output (`isAvailable`, `reasonCode`) and
   only rephrases it.
2. **Mock adapter is pluggable.** The adapter implements a fixed interface
   (`(context) => string`). Replacing the mock with a real LLM call changes one
   module; nothing else moves.
3. **Safe degradation.** Invalid or missing inputs never crash the UI — a
   fallback explanation is always returned.
4. **Pure functions.** The explainer and adapter contain no React, no DOM
   access, no `Date.now()`, and no network calls. They are unit-testable in
   isolation.

---

## 2. Inputs

The explainer accepts a single structured object:

| Field         | Type                          | Required | Description                                                          |
|---------------|-------------------------------|----------|----------------------------------------------------------------------|
| `roomLabel`   | `string`                      | yes      | Human-readable room name (e.g. `"Room A-101"`).                      |
| `start`       | `number`                      | yes      | Requested start time in minutes from midnight (`0`–`1440`).          |
| `end`         | `number`                      | yes      | Requested end time in minutes from midnight (`0`–`1440`).            |
| `isAvailable` | `boolean`                     | yes      | The verdict from `checkAvailability`.                                |
| `reasonCode`  | `ReasonCode` (enum, see §3)   | yes      | A normalized code identifying the primary reason for the verdict.    |

### TypeScript representation (proposed, not yet implemented)

```ts
type ReasonCode =
  | "AVAILABLE"
  | "INVALID_INTERVAL"
  | "START_NOT_AFTER_NOW"
  | "DURATION_EXCEEDED"
  | "ROOM_BLOCKED"
  | "OVERLAP_CONFLICT";

interface ExplainInput {
  roomLabel: string;
  start: number;
  end: number;
  isAvailable: boolean;
  reasonCode: ReasonCode;
}
```

---

## 3. Reason codes

`reasonCode` is derived from the existing `CheckResult.checks` array produced by
`checkAvailability`. The mapping is deterministic and unique — the **first
failing check** (in the order AC1a → AC1b → AC2 → AC3 → AC4) determines the
code. When all checks pass, the code is `AVAILABLE`.

| Reason Code            | Triggered by (first failing check)              | Existing AC |
|------------------------|--------------------------------------------------|-------------|
| `AVAILABLE`            | All checks pass.                                 | —           |
| `INVALID_INTERVAL`     | "Valid time interval" check fails (range/order). | AC1a        |
| `START_NOT_AFTER_NOW`  | "Start is after current time" check fails.       | AC1b        |
| `DURATION_EXCEEDED`    | "Duration ≤ 120 minutes" check fails.            | AC2         |
| `ROOM_BLOCKED`         | "Room is not blocked" check fails.               | AC3         |
| `OVERLAP_CONFLICT`     | "No overlap with existing bookings" check fails. | AC4         |

> **Invariant:** `reasonCode` is derived from `CheckResult`; it is never computed
> independently. This guarantees the checker stays the single source of truth.

---

## 4. Output

```ts
interface ExplainResult {
  explanation: string;
}
```

The `explanation` is a single string:

- **Maximum length:** 280 characters (fits in a UI banner without wrapping
  issues on mobile).
- **Language:** plain, student-friendly English. No technical codes, no raw
  minute values without context.
- **Content:** states the verdict (available / unavailable), names the room,
  references the requested time slot, and gives the primary reason in one
  sentence when unavailable.

### Examples

| Scenario                              | `explanation`                                                                       |
|---------------------------------------|-------------------------------------------------------------------------------------|
| Available                             | `"Room A-101 is available from 2:00 PM to 3:00 PM. You can book this time slot."`   |
| Overlap conflict                      | `"Room A-101 is unavailable from 2:00 PM to 3:00 PM because it overlaps an existing booking. Try a different time."` |
| Room blocked                          | `"Room A-101 is unavailable — it is currently blocked for maintenance. Pick another room."` |
| Duration exceeded                     | `"Room A-101 is unavailable because a booking can't be longer than 2 hours. Shorten your time slot."` |
| Invalid input fallback                | `"Unable to generate an explanation. Please check your input and try again."`        |

---

## 5. Acceptance criteria (AC1–AC5)

### AC1 — Explanation is produced for every verdict

> When the student presses **Check Availability**, the UI displays a short
> `explanation` string alongside (not replacing) the existing Available /
> Unavailable banner. The explanation is always present — never blank or
> undefined — for both available and unavailable results.

### AC2 — Deterministic checker remains the only source of truth

> The explainer consumes `isAvailable` and `reasonCode` derived from
> `checkAvailability`. It must **not** re-evaluate any booking rule (AC1–AC6
> from the core checker). If the checker says unavailable, the explanation says
> unavailable — and vice versa. The explanation can never contradict the
> deterministic verdict.

### AC3 — Available result explanation

> When `isAvailable === true` and `reasonCode === "AVAILABLE"`, the explanation
> confirms the room is free, names the room (`roomLabel`), and references the
> requested time range formatted in 12-hour clock (e.g. "2:00 PM to 3:00 PM").
> The tone is confirmatory.

### AC4 — Unavailable result explanation

> When `isAvailable === false`, the explanation states the room is unavailable,
> names the room, and maps the `reasonCode` to a **student-friendly reason**
> (never the raw code string). Each reason code has a dedicated message template:

| Reason Code            | Student-friendly message template                                       |
|------------------------|-------------------------------------------------------------------------|
| `INVALID_INTERVAL`     | "…the start and end times don't form a valid range."                    |
| `START_NOT_AFTER_NOW`  | "…the start time must be after the current time."                       |
| `DURATION_EXCEEDED`    | "…a booking can't be longer than 2 hours."                              |
| `ROOM_BLOCKED`         | "…it is currently blocked (<block reason>)."                            |
| `OVERLAP_CONFLICT`     | "…it overlaps an existing booking. Try a different time."               |

### AC5 — Input validation and safe failure

> If any input field is missing, empty, the wrong type, or `reasonCode` is not a
> recognized code, the explainer returns the fallback explanation:
> `"Unable to generate an explanation. Please check your input and try again."`
> The explainer **never throws** and **never crashes the UI**. Invalid inputs
> are contained — the existing availability banner and validation checklist
> continue to render correctly even if the explainer degrades.

---

## 6. Input validation and failure behavior

### Validation rules (checked in order, short-circuit on first failure)

| # | Rule                                                                         | On failure            |
|---|------------------------------------------------------------------------------|-----------------------|
| 1 | `roomLabel` is a `string`, trimmed length ≥ 1.                               | Fallback explanation  |
| 2 | `start` is a `number`, finite, `0 <= start <= 1440`.                         | Fallback explanation  |
| 3 | `end` is a `number`, finite, `0 <= end <= 1440`.                             | Fallback explanation  |
| 4 | `isAvailable` is a `boolean`.                                                | Fallback explanation  |
| 5 | `reasonCode` is one of the six defined codes (exhaustive union check).       | Fallback explanation  |

### Failure behavior

- **No exceptions thrown.** Validation failures produce the fallback string,
  not a thrown error. The caller always receives an `ExplainResult`.
- **No silent corruption.** A fallback is visibly different from a real
  explanation, so a developer can spot a wiring bug immediately.
- **No side effects.** The explainer does not log to console, write to storage,
  or mutate its inputs. (A development-mode warning log is optional but not
  required by the spec.)
- **Deterministic.** Same inputs → same `explanation` string, always. The mock
  adapter contains no randomness.

---

## 7. Architecture diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              STUDENT (UI)                               │
│  Picks room + start/end time, clicks "Check Availability"              │
└──────────────┬──────────────────────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────┐
│  1. Student Input            │   roomLabel, startStr, endStr, currentTime
│     (App.tsx form state)     │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│  2. Input Validation         │   timeToMinutes / range check
│     (src/lib/time.ts)        │   → startTime, endTime (numbers | null)
└──────────────┬───────────────┘
               │  valid times
               ▼
┌──────────────────────────────┐
│  3. Existing Availability    │   checkAvailability(room, start, end, now)
│     Checker (UNCHANGED)      │   → CheckResult { available, reasons, checks }
│     src/lib/availability.ts  │      *** SINGLE SOURCE OF TRUTH (AC1–AC6) ***
└──────────────┬───────────────┘
               │  CheckResult
               ▼
┌──────────────────────────────┐
│  4. Structured Result        │   deriveReasonCode(CheckResult) → ReasonCode
│     + Reason Code Mapping    │   assemble ExplainInput { roomLabel,
│     (new, pure)              │     start, end, isAvailable, reasonCode }
└──────────────┬───────────────┘
               │  ExplainInput
               ▼
┌──────────────────────────────┐
│  5. Mock LLM Adapter         │   explainAvailability(ExplainInput)
│     (new, pure, pluggable)   │   → { explanation: string }
│     *** no network, no AI ***│   (swap for real LLM later — same interface)
└──────────────┬───────────────┘
               │  ExplainResult
               ▼
┌──────────────────────────────┐
│  6. Validated Explanation    │   length ≤ 280, non-empty, fallback-safe
│     (output guard)           │
└──────────────┬───────────────┘
               │  explanation string
               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  7. UI Rendering (App.tsx)                                              │
│  Displays explanation below the existing Available/Unavailable banner.  │
│  Existing banner + validation checklist remain unchanged.               │
└─────────────────────────────────────────────────────────────────────────┘
```

### Data-flow invariants

```
   checkAvailability()  ──►  isAvailable  ──►  reasonCode  ──►  explanation
   (deterministic)            (authoritative)    (derived)        (rephrased)

   ◄──── NEVER flows back ◄──── NEVER overrides ◄──── NEVER re-checks ◄───
```

- The explanation layer is **downstream only**. It reads the checker's output;
  it never feeds back into it.
- The Mock LLM Adapter receives `ExplainInput` (not the raw `Room`/bookings),
  so it physically cannot re-evaluate booking rules — it only has the verdict
  and a reason code.

---

## 8. Relationship to existing project architecture

| Existing file                   | Role in this feature                                             | Changed? |
|---------------------------------|------------------------------------------------------------------|----------|
| `src/lib/availability.ts`       | Runs unchanged; produces `CheckResult`.                          | No       |
| `src/lib/availability.test.ts`  | 21 existing tests stay green.                                    | No       |
| `src/types.ts`                  | Would gain `ReasonCode`, `ExplainInput`, `ExplainResult` types.  | Future   |
| `src/lib/time.ts`               | Provides `minutesToLabel` for human-friendly time formatting.    | No       |
| `src/App.tsx`                   | Would call the explainer and render `explanation`.               | Future   |
| `src/lib/explain.ts` (new)      | `deriveReasonCode`, `explainAvailability`, mock adapter.         | Future   |
| `src/lib/explain.test.ts` (new) | Unit tests for AC1–AC5 of the explainer.                         | Future   |

### What does NOT change

- `checkAvailability` signature and behavior (AC1–AC6 from the core checker).
- `intervalsOverlap` — the overlap predicate stays in one place.
- The existing Available / Unavailable banner and validation checklist.
- The 21 existing tests.
- No backend, no login, no booking creation — the app stays read-only.

---

## 9. Out of scope (for this task)

- Implementing `explain.ts`, `explain.test.ts`, or UI changes.
- Calling a real language model (the adapter is a mock).
- Adding new booking rules or modifying AC1–AC6.
- Persisting explanations to Supabase or any storage.
- Redesigning the existing UI layout.
