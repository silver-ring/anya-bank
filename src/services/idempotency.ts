import { createHash } from 'node:crypto';

export function hashPayload(payload: Record<string, unknown>): string {
  const keys = Object.keys(payload).sort();
  const canonical = JSON.stringify(payload, keys);
  return createHash('sha256').update(canonical).digest('hex');
}
