import type { Component } from "svelte";

/** The Lucide component a process icon renders as. */
export type ProcessIconComponent = Component<{ class?: string }>;

/** Shown for a process that names no icon, or names one that Lucide does not have. */
const GENERIC = "workflow";
const DIR = "/node_modules/@lucide/svelte/dist/icons/";

// One lazy loader per Lucide icon, so a page loads only the icons its processes name (ADR-0121).
const loaders = import.meta.glob<{ default: ProcessIconComponent }>(
  "/node_modules/@lucide/svelte/dist/icons/*.js",
);

async function component(
  name: string,
): Promise<ProcessIconComponent | undefined> {
  const load = loaders[`${DIR}${name}.js`];
  return load ? (await load()).default : undefined;
}

// The names the engine accepts (ADR-0121). Every Lucide file in the folder is an icon.
const NAMES = Object.keys(loaders)
  .map((path) => path.slice(DIR.length, -".js".length))
  .filter((name) => /^[a-z][a-z0-9-]{0,62}$/.test(name))
  .sort();

/** The icon names that contain the query, in name order: up to `limit`, and how many match. */
export function matchingIcons(
  query: string,
  limit: number,
): { shown: string[]; total: number } {
  const text = query.trim().toLowerCase();
  const found = NAMES.filter((name) => name.includes(text));
  return { shown: found.slice(0, limit), total: found.length };
}

/**
 * The icon component for a process's icon name. The engine sends the name as text, so anything
 * outside the Lucide set, including a path, falls back to the generic icon.
 */
export async function processIcon(
  name: string | null,
): Promise<ProcessIconComponent> {
  const named = name === null ? undefined : await component(name);
  if (named) return named;
  return (await loaders[`${DIR}${GENERIC}.js`]()).default;
}
