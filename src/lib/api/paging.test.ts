import { describe, expect, it } from 'vitest';
import { appendPage, hasMore } from './paging';

describe('appendPage', () => {
  it('adds the next page after the rows already shown, in the engine order', () => {
    const rows = ['a', 'b'];
    expect(appendPage(rows, { items: ['c', 'd'] })).toEqual(['a', 'b', 'c', 'd']);
  });

  it('leaves the rows it was given unchanged', () => {
    const rows = ['a'];
    appendPage(rows, { items: ['b'] });
    expect(rows).toEqual(['a']);
  });

  it('keeps the rows when the next page is empty', () => {
    expect(appendPage(['a'], { items: [] })).toEqual(['a']);
  });
});

describe('hasMore', () => {
  it('is true while the engine sends a cursor', () => {
    expect(hasMore('billing/invoice')).toBe(true);
    expect(hasMore('4f6a1b2c-0000-4000-8000-000000000001')).toBe(true);
  });

  it('is false on the last page, where the cursor is null', () => {
    expect(hasMore(null)).toBe(false);
  });
});
