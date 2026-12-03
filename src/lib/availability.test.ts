import { describe, it, expect } from 'vitest';
import { checkAvailability, intervalsOverlap } from '@/lib/availability';
import type { Room, Booking, CheckResult } from '@/types';

// ──────────────────────────────────────────────
// Default fixtures (from approved test plan)
// ──────────────────────────────────────────────
const CURRENT_TIME = 540; // 09:00

function makeRoom(overrides?: Partial<Room>): Room {
  const bookings: Booking[] = [
    { start: 600, end: 660, title: 'Test Booking', owner: 'T' },
  ];
  return {
    id: 'test-room',
    name: 'Test Room',
    building: 'Test Building',
    capacity: 30,
    blocked: false,
    bookings,
    ...overrides,
  };
}

// ──────────────────────────────────────────────
// AC-to-test mapping
// ──────────────────────────────────────────────
// AC1a  Valid time interval (start >= 0, end <= 1440, start < end)
//         → T03, T04, T05, T17, T18 (end = 1440 boundary pass)
// AC1b  Start is after current time (start > currentTime, strict)
//         → T02, T16
// AC2   Duration <= 120 minutes
//         → T06 (boundary pass), T07 (boundary fail)
// AC3   Room is not blocked
//         → T13
// AC4   No overlap with existing bookings (touching endpoints allowed)
//         → T08 (touch pass), T09, T10, T11, T12 (overlaps),
//           T14 (empty bookings pass)
//         Direct intervalsOverlap tests → T19, T20, T21
// All pass (happy path + structural) → T01
// No mutation (side-effect) → T15
//
// AC5 and AC6 are manual UI checks — see comment block at bottom.

describe('checkAvailability — boundary tests T01–T21', () => {
  // ── AC: All pass (happy path) + structural assertion ──
  it('T01: 660–720 — all checks pass → available, 4 checks, no reasons', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 660, 720, CURRENT_TIME);
    expect(result.available).toBe(true);
    expect(result.reasons).toHaveLength(0);
    expect(result.checks).toHaveLength(4);
    expect(result.checks.every((c) => c.passed)).toBe(true);
  });

  // ── AC1b: start must be strictly after currentTime ──
  it('T02: 540–570 — start equals currentTime (not strictly after) → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 540, 570, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
    expect(result.reasons.some((r) => r.includes('current time'))).toBe(true);
  });

  // ── AC1a: start must be less than end ──
  it('T03: 720–720 — start equals end (zero duration) → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 720, 720, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('start time must be earlier'))).toBe(true);
  });

  // ── AC1a: start must be less than end ──
  it('T04: 750–720 — start after end (reversed) → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 750, 720, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('start time must be earlier'))).toBe(true);
  });

  // ── AC1a: end must be <= 1440 ──
  it('T05: 1380–1441 — end exceeds 24:00 ceiling → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 1380, 1441, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('00:00 and 24:00'))).toBe(true);
  });

  // ── AC2: duration must be <= 120 (boundary pass) ──
  it('T06: 720–840 — duration exactly 120 min (boundary) → available', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 720, 840, CURRENT_TIME);
    expect(result.available).toBe(true);
  });

  // ── AC2: duration must be <= 120 (boundary fail) ──
  it('T07: 720–841 — duration 121 min exceeds limit → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 720, 841, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('120 minutes'))).toBe(true);
  });

  // ── AC4: touching endpoints are allowed ──
  it('T08: 570–600 — end touches existing booking start (back-to-back) → available', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 570, 600, CURRENT_TIME);
    expect(result.available).toBe(true);
  });

  // ── AC4: fully inside existing booking ──
  it('T09: 630–690 — interval inside existing booking → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 630, 690, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('overlaps'))).toBe(true);
  });

  // ── AC4: straddles existing booking ──
  it('T10: 570–690 — interval straddles existing booking → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 570, 690, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('overlaps'))).toBe(true);
  });

  // ── AC4: contained within existing booking ──
  it('T11: 615–645 — interval contained in existing booking → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 615, 645, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('overlaps'))).toBe(true);
  });

  // ── AC4: exact match of existing booking ──
  it('T12: 600–660 — exact match of existing booking → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 600, 660, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('overlaps'))).toBe(true);
  });

  // ── AC3: room blocked flag ──
  it('T13: 660–720 with blocked=true — room is blocked → unavailable', () => {
    const room = makeRoom({ blocked: true, blockReason: 'Maintenance' });
    const result: CheckResult = checkAvailability(room, 660, 720, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('blocked'))).toBe(true);
  });

  // ── AC4: no bookings → no overlap possible ──
  it('T14: 630–690 with empty bookings — no conflicts → available', () => {
    const room = makeRoom({ bookings: [] });
    const result: CheckResult = checkAvailability(room, 630, 690, CURRENT_TIME);
    expect(result.available).toBe(true);
  });

  // ── Side-effect: no mutation of room or bookings ──
  it('T15: existing booking data remains unchanged after check', () => {
    const room = makeRoom();
    const bookingsJsonBefore = JSON.stringify(room.bookings);
    const bookingRefBefore = room.bookings[0];

    checkAvailability(room, 660, 720, CURRENT_TIME);

    expect(JSON.stringify(room.bookings)).toBe(bookingsJsonBefore);
    expect(room.bookings[0]).toBe(bookingRefBefore);
    expect(room.bookings[0].start).toBe(600);
    expect(room.bookings[0].end).toBe(660);
    expect(room.bookings[0].title).toBe('Test Booking');
    expect(room.bookings[0].owner).toBe('T');
    expect(room.bookings.length).toBe(1);
  });

  // ── AC1b: start clearly before currentTime ──
  it('T16: 480–510 — start before currentTime (in the past) → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 480, 510, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('current time'))).toBe(true);
  });

  // ── AC1a: negative start time ──
  it('T17: −30–60 — negative start time (below lower bound) → unavailable', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, -30, 60, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(result.reasons.some((r) => r.includes('00:00 and 24:00'))).toBe(true);
  });

  // ── AC1a: end = 1440 boundary (inclusive ceiling should pass) ──
  it('T18: 1320–1440 — end exactly at 24:00 ceiling (boundary) → available', () => {
    const room = makeRoom();
    const result: CheckResult = checkAvailability(room, 1320, 1440, CURRENT_TIME);
    expect(result.available).toBe(true);
  });

  // ── AC4: direct intervalsOverlap — touching start-end (back-to-back) ──
  it('T19: intervalsOverlap — [600,660) vs [660,720) touching → false (no overlap)', () => {
    expect(intervalsOverlap(600, 660, 660, 720)).toBe(false);
  });

  // ── AC4: direct intervalsOverlap — partial overlap ──
  it('T20: intervalsOverlap — [600,660) vs [630,690) partial overlap → true', () => {
    expect(intervalsOverlap(600, 660, 630, 690)).toBe(true);
  });

  // ── AC4: direct intervalsOverlap — no contact at all ──
  it('T21: intervalsOverlap — [600,660) vs [700,760) disjoint → false', () => {
    expect(intervalsOverlap(600, 660, 700, 760)).toBe(false);
  });
});

// ──────────────────────────────────────────────
// Manual UI test notes (not automated)
// ──────────────────────────────────────────────
// AC5: The UI must display "Available" or "Unavailable" with the correct
//      icon and colour after pressing Check Availability. This requires
//      visual verification in a browser — cannot be validated by a
//      headless unit test.
// AC6: The UI must show the per-rule validation check list with pass/fail
//      indicators and detail text. This is a rendering concern that
//      depends on React component output and user interaction (clicking
//      the button), which is outside the scope of Vitest unit tests.
//
// Both AC5 and AC6 should be verified manually by:
//   1. Selecting a room and entering start/end times.
//   2. Clicking "Check Availability".
//   3. Confirming the banner shows the correct verdict.
//   4. Confirming the check list shows each rule with correct pass/fail.
