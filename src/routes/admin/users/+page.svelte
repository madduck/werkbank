<script lang="ts">
  import { onMount } from 'svelte';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { createGroup, createUser, listGroups, listUsers, setMembership } from '#lib/api/endpoints';
  import { attemptFor, type Attempt } from '#lib/api/idempotency';
  import ExpandableList, { type Entry } from '#lib/admin/ExpandableList.svelte';
  import type { GroupView, UserView } from '#lib/api/types';

  let users = $state<UserView[]>([]);
  let groups = $state<GroupView[]>([]);
  let notice = $state('');
  let error = $state('');
  let busy = $state(false);

  let username = $state('');
  let password = $state('');
  let groupName = $state('');
  /** The group each user or group row has picked to add. Keys are user or group ids. */
  let pickGroup = $state<Record<string, string>>({});
  let pickUser = $state<Record<string, string>>({});

  /** Keys for retries of the same request. A changed body gets a new key. */
  let userAttempt: Attempt | null = null;
  let groupAttempt: Attempt | null = null;

  function fail(e: unknown): void {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    error = e instanceof ApiError ? e.message : 'Something went wrong.';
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
  const addableGroups = (user: UserView) =>
    groups.filter((g) => !user.groups.some((m) => m.name === g.name));

  const addableUsers = (group: GroupView) =>
    users.filter((u) => !group.members.some((m) => m.user_id === u.id));

  /** Local memberships only. Sign-in provider memberships are changed at the provider. */
  const userEntries = (user: UserView): Entry[] =>
    user.groups.map((m) => ({
      key: `${m.name}:${m.source}`,
      target: m.name,
      name: m.name,
      removable: m.source === 'local',
      note: m.source === 'oidc' ? 'from sign-in' : undefined
    }));

  const groupEntries = (group: GroupView): Entry[] =>
    group.members.map((m) => ({
      key: `${m.user_id}:${m.source}`,
      target: m.user_id,
      name: m.display_name,
      removable: m.source === 'local',
      note: m.source === 'oidc' ? 'from sign-in' : !m.is_active ? 'inactive' : undefined
    }));

  async function change(userId: string, group: string, add: boolean) {
    error = '';
    notice = '';
    busy = true;
    try {
      const result = await setMembership(userId, group, add);
      notice = result.changed ? (add ? `Added to ${group}.` : `Removed from ${group}.`) : 'No change.';
      await load();
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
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

  onMount(load);
</script>

{#if notice}<p role="status" class="mb-4 text-sm">{notice}</p>{/if}
{#if error}<p role="alert" class="mb-4 text-sm text-danger">{error}</p>{/if}

<section class="mb-8" aria-labelledby="users-heading">
  <h2 id="users-heading" class="mb-2 text-lg font-medium">Users</h2>
  <ul class="mb-4 space-y-3">
    {#each users as u (u.id)}
      <li class="border-b border-border pb-3 text-sm">
        <div class="flex justify-between gap-3">
          <span class="font-medium">{u.display_name}</span>
          <span class="font-mono text-muted">{u.id.slice(0, 8)}{u.is_active ? '' : ' · inactive'}</span>
        </div>
        <div class="mt-1">
          <ExpandableList
            entries={userEntries(u)}
            label={`Groups of ${u.display_name}`}
            emptyText="No groups"
            {busy}
            onRemove={(group) => change(u.id, group, false)}
          />
        </div>
        {#if addableGroups(u).length}
          <form
            class="mt-2 flex gap-2"
            onsubmit={(e) => {
              e.preventDefault();
              const group = pickGroup[u.id];
              if (group) change(u.id, group, true);
            }}
          >
            <label class="sr-only" for={`add-group-${u.id}`}>Add {u.display_name} to a group</label>
            <select id={`add-group-${u.id}`} bind:value={pickGroup[u.id]} class="min-h-11 rounded-md border border-border bg-surface px-2">
              <option value="">Choose a group…</option>
              {#each addableGroups(u) as g (g.id)}<option value={g.name}>{g.name}</option>{/each}
            </select>
            <button type="submit" disabled={busy || !pickGroup[u.id]} class="min-h-11 rounded-md border border-border px-3 disabled:opacity-50">Add to group</button>
          </form>
        {/if}
      </li>
    {/each}
  </ul>
  <form onsubmit={addUser} class="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
    <label class="text-sm">Username<input bind:value={username} required autocomplete="off" class="mt-1 w-full min-h-11 rounded-md border border-border bg-surface px-2" /></label>
    <label class="text-sm">Password<input type="password" bind:value={password} required autocomplete="new-password" class="mt-1 w-full min-h-11 rounded-md border border-border bg-surface px-2" /></label>
    <button class="min-h-11 self-end rounded-md bg-accent px-3 text-surface">Add user</button>
  </form>
</section>

<section class="mb-8" aria-labelledby="groups-heading">
  <h2 id="groups-heading" class="mb-2 text-lg font-medium">Groups</h2>
  <ul class="mb-4 space-y-3">
    {#each groups as g (g.id)}
      <li class="border-b border-border pb-3 text-sm">
        <div class="font-medium">{g.name}</div>
        <div class="mt-1">
          <ExpandableList
            entries={groupEntries(g)}
            label={`Members of ${g.name}`}
            emptyText="No members"
            {busy}
            onRemove={(userId) => change(userId, g.name, false)}
          />
        </div>
        {#if addableUsers(g).length}
          <form
            class="mt-2 flex gap-2"
            onsubmit={(e) => {
              e.preventDefault();
              const userId = pickUser[g.id];
              if (userId) change(userId, g.name, true);
            }}
          >
            <label class="sr-only" for={`add-user-${g.id}`}>Add a user to {g.name}</label>
            <select id={`add-user-${g.id}`} bind:value={pickUser[g.id]} class="min-h-11 rounded-md border border-border bg-surface px-2">
              <option value="">Choose a user…</option>
              {#each addableUsers(g) as u (u.id)}<option value={u.id}>{u.display_name}</option>{/each}
            </select>
            <button type="submit" disabled={busy || !pickUser[g.id]} class="min-h-11 rounded-md border border-border px-3 disabled:opacity-50">Add to group</button>
          </form>
        {/if}
      </li>
    {/each}
  </ul>
  <form onsubmit={addGroup} class="flex gap-2">
    <label class="flex-1 text-sm">Group name<input bind:value={groupName} required class="mt-1 w-full min-h-11 rounded-md border border-border bg-surface px-2" /></label>
    <button class="min-h-11 self-end rounded-md bg-accent px-3 text-surface">Add group</button>
  </form>
</section>
