import { describe, expect, it } from 'vitest';
import { FRESH_WINDOW_MS, refreshedRecently } from './tab-sync';

describe('refreshedRecently', () => {
  it('is false when there is no storage (server or tests)', () => {
    expect(refreshedRecently(1_000)).toBe(false);
  });
});
