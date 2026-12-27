/** Whether the signed-in user has open tasks, so the logo shows a dot while there are steps to do. */
export const unread = $state<{ tasks: boolean }>({ tasks: false });

/** Sets the dot from the open task ids. It stays lit until none are left. */
export function noteTasks(ids: string[]): void {
  unread.tasks = ids.length > 0;
}
