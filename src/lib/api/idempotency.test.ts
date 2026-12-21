import { describe, expect, it } from 'vitest';
import { attemptFor } from './idempotency';

describe('attemptFor', () => {
  it('reuses the key when the request is unchanged', () => {
    const first = attemptFor(null, '{"a":1}', () => 'k1');
    expect(attemptFor(first, '{"a":1}', () => 'k2').key).toBe('k1');
  });

  it('starts a new key when the request changes', () => {
    const first = attemptFor(null, '{"a":1}', () => 'k1');
    expect(attemptFor(first, '{"a":2}', () => 'k2').key).toBe('k2');
  });
});
