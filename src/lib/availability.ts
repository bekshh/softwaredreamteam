import type { Room, CheckResult } from '@/types';
import { minutesToTime, minutesToLabel } from './time';

export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  // Touching endpoints are allowed: [a,b) and [b,c) do NOT overlap.
  return aStart < bEnd && bStart < aEnd;
}

export function checkAvailability(
  room: Room,
  start: number,
  end: number,
  currentTime: number
): CheckResult {
  const checks: CheckResult['checks'] = [];
  const reasons: string[] = [];

  // AC1: valid interval range + start after current time
  const validRange = start >= 0 && end <= 1440 && start < end;
  const afterNow = start > currentTime;

  if (!validRange) {
    checks.push({
      label: 'Valid time interval',
      passed: false,
      detail: `Start time must be earlier than end time, and both must fall between 00:00 and 24:00. You entered start=${minutesToTime(start)}, end=${minutesToTime(end)}.`,
    });
    reasons.push(
      'Your start time must be earlier than your end time, and both must be between 00:00 and 24:00.'
    );
  } else if (!afterNow) {
    checks.push({
      label: 'Start is after current time',
      passed: false,
      detail: `Start ${minutesToTime(start)} is not after current time ${minutesToTime(currentTime)}.`,
    });
    reasons.push(
      `Start time (${minutesToLabel(start)}) must be after the current time (${minutesToLabel(currentTime)}).`
    );
  } else {
    checks.push({
      label: 'Valid time interval',
      passed: true,
      detail: `Interval ${minutesToTime(start)}–${minutesToTime(end)} is within range and starts after current time.`,
    });
  }

  // AC2: duration ≤ 120 minutes
  const duration = end - start;
  const withinDuration = validRange && duration <= 120;
  checks.push({
    label: 'Duration ≤ 120 minutes',
    passed: withinDuration,
    detail:
      duration <= 120
        ? `Duration is ${duration} min.`
        : `Duration is ${duration} minutes; the maximum is 120 minutes (2 hours). Shorten the duration to 120 minutes or less.`,
  });
  if (validRange && !withinDuration) {
    reasons.push(
      `Requested duration is ${duration} minutes. The maximum is 120 minutes (2 hours). Choose an earlier end time or shorten the duration to 120 minutes or less.`
    );
  }

  // AC3: room not blocked
  const notBlocked = !room.blocked;
  checks.push({
    label: 'Room is not blocked',
    passed: notBlocked,
    detail: notBlocked
      ? 'Room is open for booking.'
      : `Room is blocked: ${room.blockReason ?? 'unspecified reason'}.`,
  });
  if (!notBlocked) {
    reasons.push(
      `This room is currently blocked (${room.blockReason ?? 'reason not specified'}).`
    );
  }

  // AC4: no overlap with existing bookings (touching endpoints allowed)
  const overlappingBooking = validRange
    ? room.bookings.find((b) => intervalsOverlap(start, end, b.start, b.end)) ?? null
    : null;
  const noOverlap = validRange && overlappingBooking === null;
  checks.push({
    label: 'No overlap with existing bookings',
    passed: noOverlap,
    detail: overlappingBooking
      ? `Overlaps "${overlappingBooking.title}" (${minutesToTime(overlappingBooking.start)}–${minutesToTime(overlappingBooking.end)}). Touching endpoints are allowed.`
      : validRange
        ? 'No conflicts with existing bookings.'
        : 'Skipped — interval is not valid.',
  });
  if (overlappingBooking) {
    reasons.push(
      `The interval overlaps an existing booking: "${overlappingBooking.title}" (${minutesToLabel(overlappingBooking.start)}–${minutesToLabel(overlappingBooking.end)}). Back-to-back (touching) times are fine.`
    );
  }

  const passedAll = checks.every((c) => c.passed);
  return {
    available: passedAll,
    reasons,
    checks,
  };
}
