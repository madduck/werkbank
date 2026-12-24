export interface Attempt {
  key: string;
  fingerprint: string;
}

/**
 * The engine replays the original result for a repeated key with the same body, and rejects
 * a changed body under the same key. So a retry of an unchanged request keeps its key, and
 * any edit starts a new one.
 */
export function attemptFor(
  previous: Attempt | null,
  fingerprint: string,
  newKey: () => string = () => crypto.randomUUID(),
): Attempt {
  if (previous && previous.fingerprint === fingerprint) return previous;
  return { key: newKey(), fingerprint };
}
