# Smart Campus Room Availability Checker

Read-only React/TypeScript prototype using fictional bookings. No backend, booking creation, login or real AI requests.

## Reproduce

Validated with Node 24 and npm. Run from the repository directory:

```sh
npm ci
npm run dev -- --host 127.0.0.1
npm test
npm run typecheck
npm run build
```

Production preview: `npm run preview`. No environment variables or credentials required.

Booking rules live in `src/lib/availability.ts` (`checkAvailability`, `intervalsOverlap`). The inherited AGENTS.md uses older filenames/function names; those are not present in this export. Preserve the current API and all decision rules. The lecture numbers AC3/AC4 and AC5/AC6 differently; review requirements by meaning.

Practice 13 evidence and handoff will be in `docs/practice13/` and `evidence/`. Use an isolated feature branch and independent human approval before merging. See the team guide for the remaining GitHub work.
