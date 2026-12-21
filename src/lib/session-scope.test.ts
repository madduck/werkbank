import { describe, expect, it } from 'vitest';
import { mustClear } from './session-scope';

describe('mustClear', () => {
  it('does not clear before anything is loaded', () => {
    expect(mustClear(null, 'a')).toBe(false);
  });

  it('clears when a different user is now signed in', () => {
    expect(mustClear('a', 'b')).toBe(true);
  });

  it('keeps data for the same user', () => {
    expect(mustClear('a', 'a')).toBe(false);
  });
});
