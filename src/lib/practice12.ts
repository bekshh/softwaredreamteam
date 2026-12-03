import { SAMPLE_ROOMS } from '@/data';
import type { Room } from '@/types';
import { checkAvailability } from './availability';
import { deriveReasonCode } from './explain';
import type { ReasonCode } from './explain';
import { minutesToLabel } from './time';

export const SIMULATED_NOW = 8 * 60; // fixed simulated current time: 08:00

const REFERENCE_ROOM_ID = 'a-101';

export interface Practice12Case {
  id: string;
  description: string;
  start: number;
  durationMinutes: number;
  blockedOverride: boolean;
  expected: string;
}

export interface Practice12Result {
  id: string;
  description: string;
  expected: string;
  actual: string;
  passed: boolean;
  detail: string;
}

const CASES: Practice12Case[] = [
  {
    id: 'T1',
    description: '10:30, 30 min, unblocked room',
    start: 10 * 60 + 30,
    durationMinutes: 30,
    blockedOverride: false,
    expected: 'Available',
  },
  {
    id: 'T2',
    description: '13:15, 30 min, overlaps Physics Lab',
    start: 13 * 60 + 15,
    durationMinutes: 30,
    blockedOverride: false,
    expected: 'Unavailable',
  },
  {
    id: 'T3',
    description: '10:30, 30 min, blocked room',
    start: 10 * 60 + 30,
    durationMinutes: 30,
    blockedOverride: true,
    expected: 'Unavailable',
  },
  {
    id: 'T4',
    description: '10:30, 0 min duration',
    start: 10 * 60 + 30,
    durationMinutes: 0,
    blockedOverride: false,
    expected: 'Validation error',
  },
  {
    id: 'T5',
    description: '10:30, 121 min duration',
    start: 10 * 60 + 30,
    durationMinutes: 121,
    blockedOverride: false,
    expected: 'Validation error',
  },
  {
    id: 'T6',
    description: '07:00 start, 30 min (before simulated 08:00)',
    start: 7 * 60,
    durationMinutes: 30,
    blockedOverride: false,
    expected: 'Validation error',
  },
  {
    id: 'T7',
    description: '14:00, 30 min, back-to-back with Physics Lab',
    start: 14 * 60,
    durationMinutes: 30,
    blockedOverride: false,
    expected: 'Available',
  },
];

function makeReferenceRoom(): Room {
  const room = SAMPLE_ROOMS.find((r) => r.id === REFERENCE_ROOM_ID);
  if (!room) throw new Error('Reference room A-101 not found');
  return structuredClone(room);
}

function classify(available: boolean, reasonCode: ReasonCode): string {
  if (available) return 'Available';
  if (reasonCode === 'ROOM_BLOCKED' || reasonCode === 'OVERLAP_CONFLICT') {
    return 'Unavailable';
  }
  return 'Validation error';
}

export function runPractice12Tests(): Practice12Result[] {
  const room = makeReferenceRoom();
  const bookingsBefore = JSON.stringify(room.bookings);
  const results: Practice12Result[] = [];

  for (const c of CASES) {
    const end = c.start + c.durationMinutes;
    const result = checkAvailability(
      { ...room, blocked: c.blockedOverride },
      c.start,
      end,
      SIMULATED_NOW
    );
    const reasonCode = deriveReasonCode(result);
    const actual = classify(result.available, reasonCode);
    results.push({
      id: c.id,
      description: c.description,
      expected: c.expected,
      actual,
      passed: actual === c.expected,
      detail: `${minutesToLabel(c.start)}–${minutesToLabel(end)} · reason: ${reasonCode}`,
    });
  }

  const bookingsAfter = JSON.stringify(room.bookings);
  results.push({
    id: 'T8',
    description: 'Booking data unchanged after all checks',
    expected: 'Unchanged',
    actual: bookingsBefore === bookingsAfter ? 'Unchanged' : 'Changed',
    passed: bookingsBefore === bookingsAfter,
    detail: 'Compared the reference booking list before and after running T1–T7.',
  });

  return results;
}
