# Improve feedback for requests exceeding 120 minutes

A 121-minute request was correctly rejected but its message did not tell users how to fix the input. The message now includes the requested duration, the maximum of 120 minutes (2 hours), and asks users to choose an earlier end time or shorten the duration. The checklist gives the same guidance. Booking decisions and sample data are unchanged.

Closes #1
Closes #2

Replace these numbers if GitHub assigns different IDs. Local commit references use the planned IDs.

## Changes
- `src/lib/availability.ts`: two feedback strings only.
- `src/lib/duration-feedback.test.ts`: regression assertion for 121-minute rejection, exact actionable feedback and booking immutability.
- `vite.config.ts`: remove redundant triple-slash reference; the existing typed import already supplies Vitest configuration types. Separate commit repairs the baseline lint failure.
- `docs/practice13/`, `evidence/`: task records, handoff and actual verification output.

## Verification
Baseline: 94 tests pass, typecheck/build pass; lint fails on the redundant reference.
New regression against baseline: 1 expected failure (`evidence/regression-red.txt`).
Final: 95 tests pass; typecheck, root tsc, production build and lint pass. Development server starts and browser renders the new message.
Existing boundary/behavior cases: 0, 120, 121, overlap, blocked, adjacency and immutability all pass.

Before: ![Before](../../evidence/before-121.png)
After: ![After](../../evidence/after-121.png)

In the GitHub PR editor, upload both images from evidence/ or replace relative paths with repository image URLs.

## Risks and review gate
Low functional risk: decision expressions and bookings are untouched. Exact-copy test needs an intentional update if wording changes later. Browserslist emits an existing stale-data warning during build; build succeeds.
Independent human review is pending. Do not self-approve. NO MERGE until human approval, required checks and comment resolution. No deployment was performed.
