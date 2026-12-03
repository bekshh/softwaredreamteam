# Issue list (local drafts; GitHub IDs not yet assigned)

## Planned Issue #1: Improve feedback for invalid duration > 120
Owner: Member 2. Labels: bug, ux. Status: implemented locally, awaiting PR.
Current: `Booking length is 121 minutes — the maximum allowed is 120 minutes.`
Reproduce: Room A-101, simulated now 08:00, start 14:00, duration 121, Check Availability.
Expected: state entered duration, maximum and a concrete correction.
Acceptance: 121 remains unavailable; message includes 121, 120 minutes (2 hours), and asks to shorten the interval; 120 remains allowed in a free slot; booking data and decisions stay unchanged; checklist also gives corrective guidance.
Related: planned Issue #2. Create both issues before pushing the implementation branch; local drafts were written before changes.

## Planned Issue #2: Add regression coverage for 121 minutes
Owner: Member 3. Labels: test, regression. Status: implemented locally, awaiting PR.
Problem: existing T07 checks rejection and the limit but does not protect corrective wording or immutability on the invalid-duration path.
Acceptance: test exact message for 121, checklist guidance and no mutation; retain existing tests for 0, 120, overlap, blocked and adjacent intervals; demonstrate new test fails on baseline and passes after fix.
Related: planned Issue #1.
