export function validateSlotInput(
  start: number | null,
  end: number | null
): string | null {
  if (start === null) {
    return 'Start time must be in HH:MM format (e.g. 14:30).';
  }
  if (end === null) {
    return 'End time must be in HH:MM format (e.g. 14:30).';
  }
  return null;
}
