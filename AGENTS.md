# AGENTS.md

## Project purpose

Room availability checker prototype. A user picks a room and a time range, and the app decides whether a booking is allowed under acceptance criteria AC1–AC6. The app only checks availability — it never saves, creates, or persists a booking.

## Structure

- `src/lib/booking.ts` — `canBook`, `findConflict`, and the `Booking` type. Single source of truth for AC1–AC6 booking decisions.
- `src/lib/booking.test.ts` — Vitest tests for the booking logic.
- `src/App.tsx` — UI plus fixture data (sample rooms and bookings).
- `src/index.css` — styling (Tailwind).

## Constraints

- No backend, no login, no booking creation. The app is a read-only availability checker.
- **AC1**: `start` and `end` form a valid interval: `0 <= start < end <= 1440`, and `start` is strictly after the current time.
- **AC2**: Reject intervals longer than 120 minutes.
- **AC3**: Reject if the room is blocked.
- **AC4**: Reject if the requested interval overlaps an existing booking.
- **AC5**: Touching endpoints are allowed (back-to-back bookings do not count as an overlap).
- **AC6**: Show a clear "Available" or "Unavailable" result without changing any booking data.

## Engineering rules

- Every booking decision goes through `canBook`. The UI never re-implements booking rules.
- The overlap check exists only in `findConflict`. Do not duplicate the overlap predicate elsewhere.
- Touching bookings are not an overlap (`[a, b)` and `[b, c)` are allowed).
- Booking logic stays pure: no React, no DOM access, and no `Date.now()` in `booking.ts`.
- Prefer pure functions and minimal changes. Apply at most 2 justified refactoring patterns per task.
- Make small changes, one problem at a time.

## Commands

- `npm run dev` — start the dev server.
- `npm run test` — run the Vitest test suite.
- `npx tsc --noEmit` — typecheck.
- `npm run build` — production build.

All four must pass after every change.

## Forbidden scope changes

- Do not change AC1–AC6 behavior.
- Do not edit tests to make them pass.
- Do not rename `canBook` or change its signature.
- Do not add libraries, features, or pages.
- Do not redesign the UI or restructure folders.
- Do not touch files outside the current task.
