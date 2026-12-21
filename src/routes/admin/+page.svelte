<script lang="ts">
  import { onMount } from 'svelte';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { createGroup, createUser, getMe, listGroups, listUsers, setMembership } from '#lib/api/endpoints';
  import { attemptFor, type Attempt } from '#lib/api/idempotency';
  import type { GroupView, UserView } from '#lib/api/types';

  let isAdmin = $state<boolean | null>(null);
  let users = $state<UserView[]>([]);
  let groups = $state<GroupView[]>([]);
  let notice = $state('');
  let error = $state('');

  let username = $state('');
  let password = $state('');
  let groupName = $state('');
  let memberUser = $state('');
  let memberGroup = $state('');

  /** Keys for retries of the same request. A changed body gets a new key. */
  let userAttempt: Attempt | null = null;
  let groupAttempt: Attempt | null = null;

  function fail(e: unknown): void {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    error = e instanceof ApiError ? e.message : 'Something went wrong.';
  }

  async function load() {
    try {
      const me = await getMe();
      isAdmin = me.is_admin;
      if (!me.is_admin) return;
      const [u, g] = await Promise.all([listUsers(), listGroups()]);
      users = u.items;
      groups = g.items;
    } catch (e) {
      fail(e);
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

  async function membership(add: boolean) {
    error = '';
    notice = '';
    try {
      const result = await setMembership(memberUser, memberGroup, add);
      notice = result.changed ? (add ? 'Added.' : 'Removed.') : 'No change.';
    } catch (e) {
      fail(e);
    }
  }

  onMount(load);
</script>

<h1 class="mb-6 text-xl font-semibold">Administration</h1>

{#if isAdmin === false}
  <p class="text-muted">Administrators only.</p>
{:else if isAdmin === true}
  {#if notice}<p role="status" class="mb-4 text-sm">{notice}</p>{/if}
  {#if error}<p role="alert" class="mb-4 text-sm text-danger">{error}</p>{/if}

  <section class="mb-8" aria-labelledby="users-heading">
    <h2 id="users-heading" class="mb-2 text-lg font-medium">Users</h2>
    <ul class="mb-4">
      {#each users as u (u.id)}
        <li class="flex justify-between border-b border-border py-2 text-sm">
          <span>{u.display_name}</span>
          <span class="font-mono text-muted">{u.id.slice(0, 8)}{u.is_active ? '' : ' · inactive'}</span>
        </li>
      {/each}
    </ul>
    <form onsubmit={addUser} class="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
      <label class="text-sm">Username<input bind:value={username} required autocomplete="off" class="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1" /></label>
      <label class="text-sm">Password<input type="password" bind:value={password} required autocomplete="new-password" class="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1" /></label>
      <button class="self-end rounded-md bg-accent px-3 py-1 text-surface">Add user</button>
    </form>
  </section>

  <section class="mb-8" aria-labelledby="groups-heading">
    <h2 id="groups-heading" class="mb-2 text-lg font-medium">Groups</h2>
    <ul class="mb-4">
      {#each groups as g (g.id)}
        <li class="border-b border-border py-2 text-sm">{g.name}</li>
      {/each}
    </ul>
    <form onsubmit={addGroup} class="flex gap-2">
      <label class="flex-1 text-sm">Group name<input bind:value={groupName} required class="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1" /></label>
      <button class="self-end rounded-md bg-accent px-3 py-1 text-surface">Add group</button>
    </form>
  </section>

  <section aria-labelledby="member-heading">
    <h2 id="member-heading" class="mb-2 text-lg font-medium">Membership</h2>
    <div class="grid gap-2 sm:grid-cols-2">
      <label class="text-sm">User
        <select bind:value={memberUser} class="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1">
          <option value="">Choose…</option>
          {#each users as u (u.id)}<option value={u.id}>{u.display_name}</option>{/each}
        </select>
      </label>
      <label class="text-sm">Group
        <select bind:value={memberGroup} class="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1">
          <option value="">Choose…</option>
          {#each groups as g (g.id)}<option value={g.name}>{g.name}</option>{/each}
        </select>
      </label>
    </div>
    <div class="mt-3 flex gap-2">
      <button type="button" disabled={!memberUser || !memberGroup} onclick={() => membership(true)} class="rounded-md bg-accent px-3 py-1 text-surface disabled:opacity-50">Add to group</button>
      <button type="button" disabled={!memberUser || !memberGroup} onclick={() => membership(false)} class="rounded-md border border-border px-3 py-1 disabled:opacity-50">Remove from group</button>
    </div>
  </section>
{/if}
