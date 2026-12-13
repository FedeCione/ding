import { describe, expect, it } from 'vitest';
import { timeLabel } from './format';

describe('timeLabel', () => {
  it('writes 24-hour times in Spanish', () => {
    expect(timeLabel(9 * 60, 'es')).toBe('09:00');
    expect(timeLabel(15 * 60 + 30, 'es')).toBe('15:30');
  });

  it('keeps AM and PM on the same line as the time in English', () => {
    expect(timeLabel(9 * 60, 'en')).toBe('9:00 AM');
    expect(timeLabel(15 * 60 + 30, 'en')).toBe('3:30 PM');
    expect(timeLabel(12 * 60, 'en')).toBe('12:00 PM');
    expect(timeLabel(0, 'en')).toBe('12:00 AM');
  });
});
