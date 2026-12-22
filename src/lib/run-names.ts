import type { DefinitionView, RunView } from './api/types';

/**
 * The definition name of each run, keyed by run id. The engine's task view does not name the
 * run, so the name comes from the run's definition. A run whose definition is not given is left out.
 */
export function definitionNameByRun(runs: RunView[], definitions: DefinitionView[]): Map<string, string> {
  const names = new Map(definitions.map((d) => [d.id, d.name]));
  return new Map(
    runs.flatMap((r) => {
      const name = names.get(r.definition_id);
      return name === undefined ? [] : [[r.id, name] as const];
    })
  );
}
