import { createHash } from 'node:crypto';
import { ValidationError } from './session.ts';

// The cursor is opaque to the model. It holds the offset of the next page and a fingerprint of the
// query, so a cursor passed with other filters or another sort order is rejected instead of
// silently returning a page of a different result.

export function queryFingerprint(query: unknown): string {
  return createHash('sha256').update(JSON.stringify(query)).digest('base64url').slice(0, 12);
}

export function encodeCursor(offset: number, fingerprint: string): string {
  return Buffer.from(JSON.stringify({ offset, query: fingerprint })).toString('base64url');
}

/** The offset stored in the cursor. Throws a ValidationError if it is broken or belongs to another query. */
export function decodeCursor(cursor: string, fingerprint: string): number {
  const decoded = parseCursor(cursor);
  if (typeof decoded.offset !== 'number' || !Number.isInteger(decoded.offset) || decoded.offset < 0) {
    throw new ValidationError([
      'cursor is not valid. Pass next_cursor exactly as the previous call returned it, or leave cursor out to start at the first page.',
    ]);
  }
  if (decoded.query !== fingerprint) {
    throw new ValidationError([
      'cursor belongs to a query with other filters or another sort order. Repeat the filters and sorting of the call that returned it, or leave cursor out to start at the first page.',
    ]);
  }
  return decoded.offset;
}

function parseCursor(cursor: string): { offset?: unknown; query?: unknown } {
  try {
    const value: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    return typeof value === 'object' && value !== null ? value : {};
  } catch {
    return {};
  }
}
