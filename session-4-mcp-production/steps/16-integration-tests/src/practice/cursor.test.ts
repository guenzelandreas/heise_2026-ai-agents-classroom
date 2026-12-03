import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor, queryFingerprint } from './cursor.ts';

describe('cursor', () => {
  const fingerprint = queryFingerprint([[], 'start', 'descending']);

  it('round-trips the offset for the same query', () => {
    expect(decodeCursor(encodeCursor(40, fingerprint), fingerprint)).toBe(40);
  });

  it('rejects a cursor of another query', () => {
    const other = queryFingerprint([[], 'start', 'ascending']);
    expect(() => decodeCursor(encodeCursor(40, fingerprint), other)).toThrow(/other filters or another sort order/);
  });

  it.each(['', 'abc', 'bnVsbA', encodeCursor(-1, 'x')])('rejects the broken cursor %j', (cursor) => {
    expect(() => decodeCursor(cursor, fingerprint)).toThrow(/cursor is not valid/);
  });
});
