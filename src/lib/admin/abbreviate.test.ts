import { describe, expect, it } from 'vitest';
import { abbreviate } from './abbreviate';

describe('abbreviate', () => {
  it('shows nothing for an empty list', () => {
    expect(abbreviate([])).toBe('');
  });

  it('shows a single name as it is', () => {
    expect(abbreviate(['Finance'])).toBe('Finance');
  });

  it('names the first and counts the rest', () => {
    expect(abbreviate(['Finance', 'Editors'])).toBe('Finance, and 1 more…');
    expect(abbreviate(['Finance', 'Editors', 'Designers'])).toBe('Finance, and 2 more…');
  });
});
