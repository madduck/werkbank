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
