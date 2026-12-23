import type { RunView } from './api/types';
import { formatTime } from './time';

/**
 * The text that names a run: its process and when it started, because several runs of one process
 * can be open at once. Without the process name, the start of the run id stands in for it.
 */
export function runTitle(run: RunView, processName: string | undefined): string {
  return `${processName ?? run.id.slice(0, 8)}, started ${formatTime(run.started_at) ?? run.started_at}`;
}
