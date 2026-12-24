import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, showToast, toasts } from './toast.svelte';

describe('toasts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    toasts.length = 0;
  });
  afterEach(() => vi.useRealTimers());

  it('shows a message and removes it after the configured time', () => {
    showToast('Done');
    expect(toasts.map((t) => t.message)).toEqual(['Done']);
    vi.advanceTimersByTime(4_999);
    expect(toasts).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toasts).toHaveLength(0);
  });

  it('keeps each toast until its own time is up', () => {
    showToast('First');
    vi.advanceTimersByTime(3_000);
    showToast('Second');
    vi.advanceTimersByTime(2_000);
    expect(toasts.map((t) => t.message)).toEqual(['Second']);
  });

  it('removes a dismissed toast and ignores its later timer', () => {
    showToast('Done');
    const id = toasts[0].id;
    dismissToast(id);
    showToast('Next');
    vi.advanceTimersByTime(5_000);
    expect(toasts).toHaveLength(0);
    dismissToast(id);
    expect(toasts).toHaveLength(0);
  });
});
