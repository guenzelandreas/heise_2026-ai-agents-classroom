// Compares the tool calls of the model with the expectation of a case.
import type { Case } from './cases.ts';

export interface Call {
  /** Tool name without the server prefix, for example find_practice_sessions. */
  tool: string;
  args: unknown;
  /** The text the model got back. */
  result?: string;
}

/**
 * A pattern is an object (each of its keys must match), an array (each element must match a
 * different actual element, in any order, more actual elements are fine), `exactly(...)` (the same,
 * but no more elements), a predicate, or a value that must be equal.
 */
export type Pattern = unknown;

class Exactly {
  readonly items: Pattern[];
  constructor(items: Pattern[]) {
    this.items = items;
  }
  toJSON() {
    return { exactly: this.items };
  }
}

/** An array with exactly these elements, in any order. */
export const exactly = (...items: Pattern[]) => new Exactly(items);

/** A predicate; the label is what a failing case prints for it. */
export const predicate = (label: string, test: (value: unknown) => boolean) =>
  Object.assign((value: unknown) => test(value), { toJSON: () => `<${label}>` });

/** Any of the patterns. */
export const oneOf = (...patterns: Pattern[]) =>
  Object.assign((value: unknown) => patterns.some((pattern) => matches(pattern, value)), {
    toJSON: () => ({ oneOf: patterns }),
  });

/**
 * The argument is left out. null counts too: Mastra lets OpenAI models send null for optional
 * arguments and removes it before the call reaches the server.
 */
export const absent = predicate('absent', (value) => value === undefined || value === null);

export function matches(pattern: Pattern, actual: unknown): boolean {
  if (typeof pattern === 'function') return Boolean(pattern(actual));
  if (pattern instanceof Exactly) {
    return Array.isArray(actual) && actual.length === pattern.items.length && matchAll(pattern.items, actual);
  }
  if (Array.isArray(pattern)) return Array.isArray(actual) && matchAll(pattern, actual);
  if (pattern !== null && typeof pattern === 'object') {
    if (actual === null || typeof actual !== 'object' || Array.isArray(actual)) return false;
    return Object.entries(pattern).every(([key, value]) => matches(value, (actual as Record<string, unknown>)[key]));
  }
  return pattern === actual;
}

/** Each pattern matches a different element of actual. */
function matchAll(patterns: Pattern[], actual: unknown[], used: number[] = []): boolean {
  if (patterns.length === 0) return true;
  const [first, ...rest] = patterns;
  return actual.some(
    (item, index) => !used.includes(index) && matches(first, item) && matchAll(rest, actual, [...used, index]),
  );
}

/** Why the calls do not meet the case, or undefined if they do. */
export function check(testCase: Case, calls: Call[]): string | undefined {
  for (const tool of testCase.forbid ?? []) {
    if (calls.some((call) => tool === 'any' || call.tool === tool)) return `forbidden call: ${tool}`;
  }
  let next = 0;
  for (const expected of testCase.expect) {
    if (expected.once && calls.filter((call) => call.tool === expected.tool).length !== 1) {
      return `${expected.tool} must be called exactly once`;
    }
    const found = calls.findIndex(
      (call, index) => index >= next && call.tool === expected.tool && matches(expected.args ?? {}, call.args),
    );
    if (found < 0) return `no matching call: ${expected.tool}`;
    if (expected.first && found !== 0) return `${expected.tool} must be the first call`;
    next = found + 1;
  }
  return undefined;
}
