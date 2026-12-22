import { describe, expect, it } from 'vitest';
import { definitionNameByRun } from './run-names';
import type { DefinitionView, RunView } from './api/types';

const run = (id: string, definitionId: string) =>
  ({ id, definition_id: definitionId }) as RunView;
const definition = (id: string, name: string) => ({ id, name }) as DefinitionView;

describe('definitionNameByRun', () => {
  it('gives each run the name of the definition it was started from', () => {
    const names = definitionNameByRun(
      [run('r1', 'd1'), run('r2', 'd2'), run('r3', 'd1')],
      [definition('d1', 'Team sign-off'), definition('d2', 'Expense claim')]
    );
    expect(names).toEqual(
      new Map([
        ['r1', 'Team sign-off'],
        ['r2', 'Expense claim'],
        ['r3', 'Team sign-off']
      ])
    );
  });

  it('leaves out a run whose definition was not given', () => {
    const names = definitionNameByRun([run('r1', 'd9')], [definition('d1', 'Team sign-off')]);
    expect(names.size).toBe(0);
  });
});
