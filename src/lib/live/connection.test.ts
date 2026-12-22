import { describe, expect, it } from 'vitest';
import { connectionLabel } from './connection';

describe('connectionLabel', () => {
  it('names each socket state in words, so the state does not depend on colour', () => {
    expect(connectionLabel('connected')).toBe('Connected');
    expect(connectionLabel('connecting')).toBe('Connecting');
    expect(connectionLabel('disconnected')).toBe('Disconnected');
  });
});
