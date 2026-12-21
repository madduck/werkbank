import { afterEach, describe, expect, it, vi } from 'vitest';
import { reactivateUser, setDisplayName } from './endpoints';

/** Records each request the client sends, through the global fetch that the client uses. */
function stubFetch(status: number) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    return new Response(null, { status });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('reactivateUser', () => {
  it('posts with no body, the state-change header and the idempotency key', async () => {
    const calls = stubFetch(204);
    expect(await reactivateUser('0b1f', 'key-1')).toBeUndefined();
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/api/v1/users/0b1f/reactivate');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.body).toBeUndefined();
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get('X-Prozesswerk-Request')).toBe('1');
    expect(headers.get('Idempotency-Key')).toBe('key-1');
    expect(headers.get('Content-Type')).toBeNull();
  });
});

describe('setDisplayName', () => {
  it('posts the name as typed, as JSON, with the state-change headers', async () => {
    const calls = stubFetch(204);
    expect(await setDisplayName('0b1f', ' Jane ', 'key-2')).toBeUndefined();
    expect(calls[0].url).toBe('/api/v1/users/0b1f/display-name');
    expect(calls[0].init.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ display_name: ' Jane ' });
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get('X-Prozesswerk-Request')).toBe('1');
    expect(headers.get('Idempotency-Key')).toBe('key-2');
    expect(headers.get('Content-Type')).toBe('application/json');
  });
});
