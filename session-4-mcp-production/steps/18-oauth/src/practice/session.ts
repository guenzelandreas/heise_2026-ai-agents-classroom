/** A practice session of a musician. Date and time are wall-clock values without a time zone. */
export interface PracticeSession {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, 24-hour clock */
  start_time: string;
  duration_minutes: number;
  performance_stars: number | null;
  fun_stars: number | null;
  note: string | null;
}

export type SessionFields = Omit<PracticeSession, 'id'>;

export const MAX_DURATION_MINUTES = 1440;
export const MAX_STARS = 5;
export const MAX_NOTE_LENGTH = 1000;

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Invalid input. The message is written for the model: what is wrong and how to fix it. */
export class ValidationError extends Error {
  problems: string[];

  constructor(problems: string[], intro = 'Nothing was done. Fix the following and call the tool again:') {
    super(`${intro}\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
    this.name = 'ValidationError';
    this.problems = problems;
  }
}

export function isCalendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export function isWallClockTime(value: string): boolean {
  return TIME_PATTERN.test(value);
}

/** The problems with the given fields (fields that are left out are not checked). */
export function checkFields(fields: Partial<SessionFields>): string[] {
  const problems: string[] = [];
  const { date, start_time, duration_minutes, performance_stars, fun_stars, note } = fields;
  if (date !== undefined && !isCalendarDate(date)) {
    problems.push(`date "${date}" is not a calendar date. Use YYYY-MM-DD, for example 2026-12-03.`);
  }
  if (start_time !== undefined && !isWallClockTime(start_time)) {
    problems.push(`start_time "${start_time}" is not a time of day. Use HH:MM on a 24-hour clock, for example 18:30.`);
  }
  if (duration_minutes !== undefined && !isIntegerBetween(duration_minutes, 1, MAX_DURATION_MINUTES)) {
    problems.push(
      `duration_minutes ${duration_minutes} is out of range. Use whole minutes from 1 to ${MAX_DURATION_MINUTES}.`,
    );
  }
  for (const [name, stars] of [
    ['performance_stars', performance_stars],
    ['fun_stars', fun_stars],
  ] as const) {
    if (stars !== undefined && stars !== null && !isIntegerBetween(stars, 0, MAX_STARS)) {
      problems.push(
        `${name} ${stars} is out of range. Use a whole number from 0 to ${MAX_STARS}, or null for no rating.`,
      );
    }
  }
  if (note !== undefined && note !== null && (note.length === 0 || note.length > MAX_NOTE_LENGTH)) {
    problems.push(
      note.length === 0
        ? 'note is empty. Leave it out, or use null to remove a note.'
        : `note has ${note.length} characters. Shorten it to at most ${MAX_NOTE_LENGTH}.`,
    );
  }
  return problems;
}

function isIntegerBetween(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}
