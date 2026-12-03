import { describe, it, expect } from 'vitest';
import { runPractice12Tests } from './practice12';

describe('Practice #12 test runner', () => {
  const results = runPractice12Tests();
  const byId = new Map(results.map((r) => [r.id, r]));

  it('returns eight results T1-T8', () => {
    expect(results).toHaveLength(8);
  });

  it('T1 is available', () => {
    expect(byId.get('T1')?.actual).toBe('Available');
    expect(byId.get('T1')?.passed).toBe(true);
  });

  it('T2 overlaps Physics Lab', () => {
    expect(byId.get('T2')?.actual).toBe('Unavailable');
  });

  it('T3 blocked room is unavailable', () => {
    expect(byId.get('T3')?.actual).toBe('Unavailable');
  });

  it('T4 zero duration is a validation error', () => {
    expect(byId.get('T4')?.actual).toBe('Validation error');
  });

  it('T5 121 minutes is a validation error', () => {
    expect(byId.get('T5')?.actual).toBe('Validation error');
  });

  it('T6 start before simulated now is a validation error', () => {
    expect(byId.get('T6')?.actual).toBe('Validation error');
  });

  it('T7 back-to-back slot is available', () => {
    expect(byId.get('T7')?.actual).toBe('Available');
  });

  it('T8 booking data unchanged', () => {
    expect(byId.get('T8')?.actual).toBe('Unchanged');
    expect(byId.get('T8')?.passed).toBe(true);
  });

  it('all eight tests pass', () => {
    expect(results.every((r) => r.passed)).toBe(true);
  });
});
