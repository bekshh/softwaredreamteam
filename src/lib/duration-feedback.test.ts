import { describe, expect, it } from 'vitest';
import { checkAvailability } from './availability';
import type { Room } from '@/types';

describe('Practice 13 duration feedback regression (planned #2)', () => {
  it('rejects 121 minutes with actionable feedback and preserves booking data', () => {
    const room: Room = {
      id: 'fictional', name: 'Test Room', building: 'Test Building',
      capacity: 10, blocked: false,
      bookings: [{ start: 600, end: 660, title: 'Fictional class', owner: 'Test' }],
    };
    const before = structuredClone(room);
    const booking = room.bookings[0];
    const result = checkAvailability(room, 840, 961, 480);
    expect(result.available).toBe(false);
    expect(result.reasons).toEqual([
      'Requested duration is 121 minutes. The maximum is 120 minutes (2 hours). Choose an earlier end time or shorten the duration to 120 minutes or less.',
    ]);
    expect(result.checks.find(c => c.label === 'Duration ≤ 120 minutes')).toEqual({
      label: 'Duration ≤ 120 minutes', passed: false,
      detail: 'Duration is 121 minutes; the maximum is 120 minutes (2 hours). Shorten the duration to 120 minutes or less.',
    });
    expect(room).toEqual(before);
    expect(room.bookings[0]).toBe(booking);
  });
});
