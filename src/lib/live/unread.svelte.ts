/** Whether the signed-in user has tasks that arrived since the dashboard last showed them. */
export const unread = $state<{ tasks: boolean }>({ tasks: false });

/** The open task ids seen so far in this tab. Null until the first read sets the baseline. */
let known: Set<string> | null = null;

/**
 * Records the open task ids. A task that was not there before sets the dot, unless the dashboard is
 * open: it lists the tasks itself. The first call only sets the baseline, so existing tasks do not
 * light the dot on sign-in.
 */
export function noteTasks(ids: string[], onDashboard: boolean): void {
  const fresh = known !== null && ids.some((id) => !known?.has(id));
  known = new Set(ids);
  if (fresh && !onDashboard) unread.tasks = true;
}
