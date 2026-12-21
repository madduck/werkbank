<script lang="ts">
  import { onMount } from 'svelte';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import {
    createGroup,
    createUser,
    deactivateUser,
    deleteGroup,
    listGroups,
    listUsers,
    setMembership
  } from '#lib/api/endpoints';
  import { attemptFor, type Attempt } from '#lib/api/idempotency';
  import ConfirmDialog, { type Pending } from '#lib/admin/ConfirmDialog.svelte';
  import Pill from '#lib/admin/Pill.svelte';
  import type { GroupView, UserView } from '#lib/api/types';

  let users = $state<UserView[]>([]);
  let groups = $state<GroupView[]>([]);
  let notice = $state('');
  let error = $state('');
  let busy = $state(false);
  let pending = $state<Pending | null>(null);

  let username = $state('');
  let password = $state('');
  let groupName = $state('');
  /** The add control in each row. It resets after a choice. */
  let pick = $state<Record<string, string>>({});

  /** Keys for retries of the same request. A changed body gets a new key. */
  let userAttempt: Attempt | null = null;
  let groupAttempt: Attempt | null = null;
  let deactivateAttempt: Attempt | null = null;

  /** The engine's problem slug, in words a person can act on. */
  const REASONS: Record<string, string> = {
    group_in_use: 'A deployed definition names this group, so it cannot be deleted.',
    group_protected: 'The Administrators group cannot be deleted.',
    user_has_waiting_tasks: 'This person still has waiting tasks. Finish or reassign them first.',
    last_active_administrator: 'This is the last active administrator.'
  };

  function fail(e: unknown): void {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    error = e instanceof ApiError ? (REASONS[e.problem ?? ''] ?? e.message) : 'Something went wrong.';
  }

  async function load() {
    try {
      const [u, g] = await Promise.all([listUsers(), listGroups()]);
      users = u.items;
      groups = g.items;
    } catch (e) {
      fail(e);
    }
  }

  /** Groups the user is not in, from any source, so the add control offers only new ones. */
  const addableGroups = (user: UserView) => groups.filter((g) => !user.groups.some((m) => m.name === g.name));
  const addableUsers = (group: GroupView) => users.filter((u) => !group.members.some((m) => m.user_id === u.id));

  /** Runs one membership change and reloads. Returns whether it went through. */
  async function change(userId: string, group: string, add: boolean): Promise<boolean> {
    error = '';
    notice = '';
    busy = true;
    try {
      const result = await setMembership(userId, group, add);
      notice = result.changed ? (add ? `Added to ${group}.` : `Removed from ${group}.`) : 'No change.';
      await load();
      return true;
    } catch (e) {
      fail(e);
      return false;
    } finally {
      busy = false;
    }
  }

  function confirmRemove(userId: string, userName: string, group: string) {
    pending = {
      title: `Remove ${userName} from ${group}?`,
      message: `${userName} loses the access that ${group} gives. Tasks already assigned stay as they are.`,
      confirmLabel: 'Remove',
      run: () => change(userId, group, false)
    };
  }

  function confirmDeactivate(user: UserView) {
    pending = {
      title: `Deactivate ${user.display_name}?`,
      message:
        'Their sessions end, and they cannot sign in again. Their history stays in every run. The account cannot be deleted, because its history must stay.',
      confirmLabel: 'Deactivate',
      reasonLabel: 'Reason, kept with the account',
      run: async (reason) => {
        error = '';
        notice = '';
        deactivateAttempt = attemptFor(deactivateAttempt, JSON.stringify({ user: user.id, reason }));
        try {
          await deactivateUser(user.id, reason, deactivateAttempt.key);
          deactivateAttempt = null;
          notice = `Deactivated ${user.display_name}.`;
          await load();
          return true;
        } catch (e) {
          fail(e);
          return false;
        }
      }
    };
  }

  function confirmDeleteGroup(group: GroupView) {
    pending = {
      title: `Delete ${group.name}?`,
      message: `This removes the group and its ${group.members.length} membership${group.members.length === 1 ? '' : 's'}. It cannot be undone.`,
      confirmLabel: 'Delete group',
      run: async () => {
        error = '';
        notice = '';
        try {
          await deleteGroup(group.name);
          notice = `Deleted ${group.name}.`;
          await load();
          return true;
        } catch (e) {
          fail(e);
          return false;
        }
      }
    };
  }

  async function addUser(event: SubmitEvent) {
    event.preventDefault();
    error = '';
    notice = '';
    const body = { username, password };
    userAttempt = attemptFor(userAttempt, JSON.stringify(body));
    try {
      await createUser(body, userAttempt.key);
      userAttempt = null;
      notice = `Created ${username}.`;
      username = '';
      password = '';
      await load();
    } catch (e) {
      // Never echo the password. Show only the engine's message.
      fail(e);
    }
  }

  async function addGroup(event: SubmitEvent) {
    event.preventDefault();
    error = '';
    notice = '';
    const body = { name: groupName };
    groupAttempt = attemptFor(groupAttempt, JSON.stringify(body));
    try {
      await createGroup(groupName, groupAttempt.key);
      groupAttempt = null;
      notice = `Created group ${groupName}.`;
      groupName = '';
      await load();
    } catch (e) {
      fail(e);
    }
  }

  /** The add control is a pill in the same row. Choosing a name adds at once. */
  async function choose(key: string, add: (value: string) => Promise<boolean>) {
    const value = pick[key];
    if (!value) return;
    pick[key] = '';
    await add(value);
  }

  const selectClass =
    'min-h-11 rounded-full border border-dashed border-border bg-surface px-3 text-sm text-muted disabled:opacity-50';

  onMount(load);
</script>

{#if notice}<p role="status" class="mb-4 text-sm">{notice}</p>{/if}
{#if error}<p role="alert" class="mb-4 text-sm text-danger">{error}</p>{/if}

<section class="mb-10" aria-labelledby="users-heading">
  <h2 id="users-heading" class="mb-3 text-lg font-medium">Users</h2>
  <div class="overflow-x-auto">
    <table class="w-full min-w-[32rem] text-left text-sm">
      <caption class="sr-only">Users and their groups</caption>
      <thead class="border-b border-border text-muted">
        <tr>
          <th scope="col" class="py-2 pr-4 font-medium">Name</th>
          <th scope="col" class="py-2 pr-4 font-medium">Groups</th>
          <th scope="col" class="py-2 font-medium">Account</th>
        </tr>
      </thead>
      <tbody>
        {#each users as u (u.id)}
          <tr class="border-b border-border align-top">
            <td class="py-3 pr-4">
              <div class="font-medium">{u.display_name}</div>
              <div class="font-mono text-xs text-muted">{u.id}</div>
            </td>
            <td class="py-3 pr-4">
              <div class="flex flex-wrap items-center gap-2">
                {#each u.groups as m (`${m.name}:${m.source}`)}
                  <Pill
                    label={m.name}
                    note={m.source === 'oidc' ? 'from sign-in' : undefined}
                    disabled={busy}
                    onRemove={m.source === 'local' ? () => confirmRemove(u.id, u.display_name, m.name) : undefined}
                  />
                {/each}
                {#if addableGroups(u).length && u.is_active}
                  <label class="sr-only" for={`add-group-${u.id}`}>Add {u.display_name} to a group</label>
                  <select
                    id={`add-group-${u.id}`}
                    class={selectClass}
                    disabled={busy}
                    bind:value={pick[u.id]}
                    onchange={() => choose(u.id, (group) => change(u.id, group, true))}
                  >
                    <option value="">+ Add group</option>
                    {#each addableGroups(u) as g (g.id)}<option value={g.name}>{g.name}</option>{/each}
                  </select>
                {/if}
              </div>
            </td>
            <td class="py-3">
              {#if u.is_active}
                <button
                  type="button"
                  disabled={busy}
                  onclick={() => confirmDeactivate(u)}
                  aria-label={`Deactivate ${u.display_name}`}
                  title={`Deactivate ${u.display_name}`}
                  class="grid min-h-11 min-w-11 place-items-center rounded-md border border-border disabled:opacity-50"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <line x1="17" x2="22" y1="8" y2="13" />
                    <line x1="22" x2="17" y1="8" y2="13" />
                  </svg>
                </button>
              {:else}
                <span class="text-muted">Deactivated</span>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <form onsubmit={addUser} class="mt-6 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
    <label class="text-sm">Username<input bind:value={username} required autocomplete="off" class="mt-1 min-h-11 w-full rounded-md border border-border bg-surface px-2" /></label>
    <label class="text-sm">Password<input type="password" bind:value={password} required autocomplete="new-password" class="mt-1 min-h-11 w-full rounded-md border border-border bg-surface px-2" /></label>
    <button class="min-h-11 self-end rounded-md bg-accent px-3 text-surface">Add user</button>
  </form>
</section>

<section aria-labelledby="groups-heading">
  <h2 id="groups-heading" class="mb-3 text-lg font-medium">Groups</h2>
  <div class="overflow-x-auto">
    <table class="w-full min-w-[32rem] text-left text-sm">
      <caption class="sr-only">Groups and their members</caption>
      <thead class="border-b border-border text-muted">
        <tr>
          <th scope="col" class="py-2 pr-4 font-medium">Name</th>
          <th scope="col" class="py-2 pr-4 font-medium">Members</th>
          <th scope="col" class="py-2 font-medium">Group</th>
        </tr>
      </thead>
      <tbody>
        {#each groups as g (g.id)}
          <tr class="border-b border-border align-top">
            <td class="py-3 pr-4">
              <div class="font-medium">{g.name}</div>
              <div class="font-mono text-xs text-muted">{g.id}</div>
            </td>
            <td class="py-3 pr-4">
              <div class="flex flex-wrap items-center gap-2">
                {#each g.members as m (`${m.user_id}:${m.source}`)}
                  <Pill
                    label={m.display_name}
                    note={m.source === 'oidc' ? 'from sign-in' : !m.is_active ? 'deactivated' : undefined}
                    disabled={busy}
                    onRemove={m.source === 'local'
                      ? () => confirmRemove(m.user_id, m.display_name, g.name)
                      : undefined}
                  />
                {/each}
                {#if addableUsers(g).length}
                  <label class="sr-only" for={`add-user-${g.id}`}>Add a user to {g.name}</label>
                  <select
                    id={`add-user-${g.id}`}
                    class={selectClass}
                    disabled={busy}
                    bind:value={pick[g.id]}
                    onchange={() => choose(g.id, (userId) => change(userId, g.name, true))}
                  >
                    <option value="">+ Add user</option>
                    {#each addableUsers(g) as u (u.id)}<option value={u.id}>{u.display_name}</option>{/each}
                  </select>
                {/if}
              </div>
            </td>
            <td class="py-3">
              <button
                type="button"
                disabled={busy || g.name === 'Administrators'}
                title={g.name === 'Administrators' ? 'The Administrators group cannot be deleted.' : undefined}
                onclick={() => confirmDeleteGroup(g)}
                class="min-h-11 rounded-md border border-border px-3 disabled:opacity-50"
              >
                Delete {g.name}
              </button>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <form onsubmit={addGroup} class="mt-6 flex gap-2">
    <label class="flex-1 text-sm">Group name<input bind:value={groupName} required class="mt-1 min-h-11 w-full rounded-md border border-border bg-surface px-2" /></label>
    <button class="min-h-11 self-end rounded-md bg-accent px-3 text-surface">Add group</button>
  </form>
</section>

<ConfirmDialog bind:pending />
