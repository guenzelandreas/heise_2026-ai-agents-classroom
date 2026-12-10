import { describe, expect, it } from 'vitest';
import { checkFields, isCalendarDate, isWallClockTime } from './session.ts';

describe('isCalendarDate', () => {
  it.each(['2026-12-03', '2024-02-29', '2026-01-31'])('accepts %s', (value) => {
    expect(isCalendarDate(value)).toBe(true);
  });

  it.each(['2026-02-30', '2025-02-29', '2026-13-01', '2026-12-3', '03.12.2026', '2026-12-03T18:00'])(
    'rejects %s',
    (value) => {
      expect(isCalendarDate(value)).toBe(false);
    },
  );
});

describe('isWallClockTime', () => {
  it.each(['00:00', '09:05', '18:30', '23:59'])('accepts %s', (value) => {
    expect(isWallClockTime(value)).toBe(true);
  });

  it.each(['24:00', '9:05', '18:60', '18:30:00', '6pm'])('rejects %s', (value) => {
    expect(isWallClockTime(value)).toBe(false);
  });
});

describe('checkFields', () => {
  it('accepts a complete, valid session', () => {
    expect(
      checkFields({
        date: '2026-12-03',
        start_time: '18:30',
        duration_minutes: 45,
        performance_stars: 0,
        fun_stars: 5,
        note: 'Scales in all keys',
      }),
    ).toEqual([]);
  });

  it('checks only the fields that are given, and accepts null for ratings and note', () => {
    expect(checkFields({ performance_stars: null, fun_stars: null, note: null })).toEqual([]);
    expect(checkFields({})).toEqual([]);
  });

  it('names every problem and how to fix it', () => {
    const problems = checkFields({
      date: '2026-02-30',
      start_time: '24:00',
      duration_minutes: 0,
      performance_stars: 6,
      fun_stars: 2.5,
      note: 'x'.repeat(1001),
    });
    expect(problems).toEqual([
      'date "2026-02-30" is not a calendar date. Use YYYY-MM-DD, for example 2026-12-03.',
      'start_time "24:00" is not a time of day. Use HH:MM on a 24-hour clock, for example 18:30.',
      'duration_minutes 0 is out of range. Use whole minutes from 1 to 1440.',
      'performance_stars 6 is out of range. Use a whole number from 0 to 5, or null for no rating.',
      'fun_stars 2.5 is out of range. Use a whole number from 0 to 5, or null for no rating.',
      'note has 1001 characters. Shorten it to at most 1000.',
    ]);
  });

  it('rejects an empty note', () => {
    expect(checkFields({ note: '' })).toEqual(['note is empty. Leave it out, or use null to remove a note.']);
  });
});
