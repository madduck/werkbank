<script lang="ts">
  import { onMount, tick } from "svelte";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import {
    createGroup,
    createUser,
    deactivateUser,
    deleteGroup,
    listAllGroups,
    listAllUsers,
    reactivateUser,
    setDisplayName,
    setMembership,
    setPassword,
  } from "#lib/api/endpoints";
  import type { MessageKey } from "#lib/i18n/en";
  import { t } from "#lib/i18n/i18n.svelte";
  import {
    loadPasswordMinimum,
    passwordPolicy,
  } from "#lib/password-minimum.svelte";
  import {
    passwordHint,
    passwordTooShort,
    passwordTooShortMessage,
  } from "#lib/password-policy";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import ConfirmDialog, { type Pending } from "#lib/admin/ConfirmDialog.svelte";
  import Pill from "#lib/admin/Pill.svelte";
  import { MultiSelect } from "svelte-widgets";
  import { selectLabels } from "#lib/select-labels";
  import type { GroupView, UserEntry, UserView } from "#lib/api/types";
  import { showToast } from "#lib/toast.svelte";

  let users = $state<UserEntry[]>([]);
  let groups = $state<GroupView[]>([]);
  let busy = $state(false);
  let pending = $state<Pending | null>(null);
  /** The local user whose new password is being typed, if any. */
  let passwordFor = $state<UserView | null>(null);
  let newPassword = $state("");
  /** Shown under the set-password field when the submit is blocked. */
  let passwordError = $state("");
  let addPasswordError = $state("");
  /** The local user whose display name is being edited, the name typed so far, and any refusal. */
  let renaming = $state<UserEntry | null>(null);
  let newName = $state("");
  let renameError = $state("");
  let renameInput = $state<HTMLInputElement>();

  let username = $state("");
  let password = $state("");
  let groupName = $state("");

  /** Keys for retries of the same request. A changed body gets a new key. */
  let userAttempt: Attempt | null = null;
  let groupAttempt: Attempt | null = null;
  let deactivateAttempt: Attempt | null = null;
  let reactivateAttempt: Attempt | null = null;
  let passwordAttempt: Attempt | null = null;
  let renameAttempt: Attempt | null = null;

  /** The engine's problem slug, in words a person can act on. */
  const REASONS: Record<string, MessageKey> = {
    username_taken: "users.reason.username_taken",
    group_taken: "users.reason.group_taken",
    group_in_use: "users.reason.group_in_use",
    group_protected: "users.reason.group_protected",
    user_has_waiting_tasks: "users.reason.user_has_waiting_tasks",
    user_closes_open_vote: "users.reason.user_closes_open_vote",
    last_active_administrator: "users.reason.last_active_administrator",
  };

  function fail(e: unknown): void {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    const key = e instanceof ApiError ? REASONS[e.problem ?? ""] : undefined;
    showToast(
      e instanceof ApiError ? (key ? t(key) : e.message) : t("error.generic"),
      "error",
    );
  }

  async function load() {
    try {
      [users, groups] = await Promise.all([listAllUsers(), listAllGroups()]);
    } catch (e) {
      fail(e);
    }
  }

  /** Groups the user is not in, from any source, so the add control offers only new ones. */
  const addableGroups = (user: UserView) =>
    groups.filter((g) => !user.groups.some((m) => m.name === g.name));
  const addableUsers = (group: GroupView) =>
    users.filter((u) => !group.members.some((m) => m.user_id === u.id));
  /** Every member of a group is in the user list, so the lookup always finds one. */
  const userById = (id: string) => users.find((u) => u.id === id)!;

  /** Runs one membership change and reloads. Returns whether it went through. */
  async function change(
    user: UserEntry,
    group: string,
    add: boolean,
  ): Promise<boolean> {
    busy = true;
    try {
      const result = await setMembership(user.id, group, add);
      showToast(
        result.changed
          ? add
            ? t("users.added", { user: user.display_name, group })
            : t("users.removed", { user: user.display_name, group })
          : t("users.noChange", { user: user.display_name, group }),
      );
      await load();
      return true;
    } catch (e) {
      fail(e);
      // The picker shows its own change before the server answers, so reload to undo it.
      await load();
      return false;
    } finally {
      busy = false;
    }
  }

  function confirmDeactivate(user: UserView) {
    pending = {
      title: t("users.deactivateTitle", { name: user.display_name }),
      message: t("users.deactivateMessage"),
      confirmLabel: t("users.deactivateConfirm"),
      reasonLabel: t("users.deactivateReason"),
      run: async (reason) => {
        deactivateAttempt = attemptFor(
          deactivateAttempt,
          JSON.stringify({ user: user.id, reason }),
        );
        try {
          await deactivateUser(user.id, reason, deactivateAttempt.key);
          deactivateAttempt = null;
          showToast(t("users.deactivatedDone", { name: user.display_name }));
          await load();
          return true;
        } catch (e) {
          fail(e);
          return false;
        }
      },
    };
  }

  async function reactivate(user: UserEntry) {
    busy = true;
    reactivateAttempt = attemptFor(reactivateAttempt, user.id);
    try {
      await reactivateUser(user.id, reactivateAttempt.key);
      reactivateAttempt = null;
      showToast(t("users.reactivated", { name: user.display_name }));
      await load();
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }

  function openRename(user: UserEntry) {
    renaming = user;
    newName = user.display_name;
    renameError = "";
    renameAttempt = null;
    tick().then(() => renameInput?.focus());
  }

  /** Returns focus to the name the form replaced. */
  function closeRename() {
    const id = renaming?.id;
    renaming = null;
    newName = "";
    renameError = "";
    renameAttempt = null;
    tick().then(() => id && document.getElementById(`rename-${id}`)?.focus());
  }

  async function saveName(event: SubmitEvent, user: UserEntry) {
    event.preventDefault();
    renameError = "";
    // Only the empty check trims. The engine trims the stored value and is the authority.
    if (!newName.trim()) {
      renameError = t("users.nameRule");
      return;
    }
    busy = true;
    renameAttempt = attemptFor(
      renameAttempt,
      JSON.stringify({ user: user.id, display_name: newName }),
    );
    try {
      await setDisplayName(user.id, newName, renameAttempt.key);
      renameAttempt = null;
      closeRename();
      showToast(t("users.renamed", { name: user.display_name }));
      await load();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422)
        renameError = t("users.nameRule");
      else if (e instanceof ApiError && e.status === 404)
        renameError = t("users.noLocalLogin");
      else fail(e);
    } finally {
      busy = false;
    }
  }

  function openPassword(user: UserView) {
    passwordFor = user;
    newPassword = "";
    passwordAttempt = null;
    passwordError = "";
  }

  function closePassword() {
    passwordFor = null;
    newPassword = "";
    passwordAttempt = null;
    passwordError = "";
  }

  async function changePassword(event: SubmitEvent, user: UserView) {
    event.preventDefault();
    const minimum = passwordPolicy.minLength;
    passwordError =
      minimum !== null && passwordTooShort(newPassword, minimum)
        ? passwordTooShortMessage(minimum)
        : "";
    if (passwordError) return;
    busy = true;
    // Same fingerprint scheme as createUser: the password is kept only in memory, never echoed.
    passwordAttempt = attemptFor(
      passwordAttempt,
      JSON.stringify({ user: user.id, password: newPassword }),
    );
    try {
      await setPassword(user.id, newPassword, passwordAttempt.key);
      closePassword();
      showToast(t("users.passwordChanged", { name: user.display_name }));
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }

  function confirmDeleteGroup(group: GroupView) {
    const count = group.members.length;
    pending = {
      title: t("users.deleteTitle", { name: group.name }),
      message: t("users.deleteMessage", {
        memberships:
          count === 1
            ? t("users.membershipOne")
            : t("users.membershipMany", { count }),
      }),
      confirmLabel: t("users.deleteConfirm"),
      run: async () => {
        try {
          await deleteGroup(group.name);
          showToast(t("users.deleted", { name: group.name }));
          await load();
          return true;
        } catch (e) {
          fail(e);
          return false;
        }
      },
    };
  }

  async function addUser(event: SubmitEvent) {
    event.preventDefault();
    const minimum = passwordPolicy.minLength;
    addPasswordError =
      minimum !== null && passwordTooShort(password, minimum)
        ? passwordTooShortMessage(minimum)
        : "";
    if (addPasswordError) return;
    const body = { username, password };
    userAttempt = attemptFor(userAttempt, JSON.stringify(body));
    try {
      await createUser(body, userAttempt.key);
      userAttempt = null;
      showToast(t("users.created", { name: username }));
      username = "";
      password = "";
      await load();
    } catch (e) {
      // Never echo the password. Show only the engine's message.
      fail(e);
    }
  }

  async function addGroup(event: SubmitEvent) {
    event.preventDefault();
    const body = { name: groupName };
    groupAttempt = attemptFor(groupAttempt, JSON.stringify(body));
    try {
      await createGroup(groupName, groupAttempt.key);
      groupAttempt = null;
      showToast(t("users.groupCreated", { name: groupName }));
      groupName = "";
      await load();
    } catch (e) {
      fail(e);
    }
  }

  onMount(() => {
    load();
    loadPasswordMinimum();
  });
</script>

<section class="mb-10" aria-labelledby="users-heading">
  <h2 id="users-heading" class="mb-3 text-lg font-medium">
    {t("users.usersHeading")}
  </h2>
  <div
    role="table"
    aria-label={t("users.usersTable")}
    class="w-full text-left text-sm"
  >
    <div
      role="row"
      class="hidden gap-4 border-b border-border py-2 text-muted sm:flex"
    >
      <span role="columnheader" class="w-48 shrink-0 font-medium">
        {t("users.colName")}
      </span>
      <span role="columnheader" class="min-w-0 flex-1 font-medium">
        {t("users.colGroups")}
      </span>
      <span role="columnheader" class="w-36 shrink-0 font-medium">
        {t("users.colAccount")}
      </span>
    </div>
    <div role="rowgroup">
      {#each users as u (u.id)}
        <div
          role="row"
          class="flex flex-col gap-2 border-b border-border py-3 sm:flex-row sm:items-start sm:gap-4"
        >
          <div role="cell" class="min-w-0 sm:w-48 sm:shrink-0">
            {#if renaming?.id === u.id}
              <form onsubmit={(e) => saveName(e, u)} class="grid gap-1">
                <input
                  bind:this={renameInput}
                  bind:value={newName}
                  required
                  maxlength="255"
                  autocomplete="off"
                  disabled={busy}
                  aria-label={t("users.displayNameOf", {
                    name: u.display_name,
                  })}
                  aria-describedby={renameError
                    ? `name-help-${u.id} name-error-${u.id}`
                    : `name-help-${u.id}`}
                  class="min-h-11 w-full rounded-md border border-control bg-surface px-2 font-medium"
                />
                <p id={`name-help-${u.id}`} class="text-xs text-muted">
                  {t("users.nameHelp")}
                </p>
                {#if renameError}<p
                    id={`name-error-${u.id}`}
                    role="alert"
                    class="text-sm text-danger"
                  >
                    {renameError}
                  </p>{/if}
                <div>
                  <button
                    type="button"
                    disabled={busy}
                    onclick={closeRename}
                    class="min-h-11 rounded-md border border-control px-3 disabled:opacity-50"
                  >
                    {t("common.cancel")}
                  </button>
                </div>
              </form>
            {:else if u.local_login}
              <button
                type="button"
                id={`rename-${u.id}`}
                disabled={busy}
                onclick={() => openRename(u)}
                title={t("users.clickToRename")}
                class="-my-2.5 block w-fit max-w-full break-words rounded-md py-2.5 text-left font-medium underline-offset-4 hover:underline disabled:opacity-50"
              >
                {u.display_name}
              </button>
            {:else}
              <div class="break-words font-medium">{u.display_name}</div>
            {/if}
            <div class="font-mono text-xs text-muted" title={u.id}>
              {u.id.slice(0, 8)}
            </div>
          </div>
          <div role="cell" class="min-w-0 sm:flex-1">
            <div class="flex flex-wrap">
              {#each u.groups.filter((m) => m.source !== "local") as m (m.name)}
                <Pill label={m.name} note={t("users.oidc")} />
              {/each}
            </div>
            <MultiSelect
              labels={selectLabels()}
              id={`groups-${u.id}`}
              aria-label={t("users.groupsOf", { name: u.display_name })}
              placeholder={t("users.addGroup")}
              options={addableGroups(u).map((g) => ({
                label: g.name,
                value: g.name,
              }))}
              value={u.groups
                .filter((m) => m.source === "local")
                .map((m) => ({ label: m.name, value: m.name }))}
              disabled={!u.is_active}
              on_add={({ option }) => change(u, option.value, true)}
              on_remove={({ option }) => change(u, option.value, false)}
            />
            {#if passwordFor?.id === u.id}
              <form
                onsubmit={(e) => changePassword(e, u)}
                class="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end"
              >
                <label class="text-sm">
                  {t("users.newPasswordFor", { name: u.display_name })}
                  <input
                    type="password"
                    bind:value={newPassword}
                    required
                    maxlength="4096"
                    autocomplete="new-password"
                    disabled={busy}
                    aria-describedby={passwordError
                      ? `password-help-${u.id} password-error-${u.id}`
                      : `password-help-${u.id}`}
                    class="mt-1 min-h-11 w-full rounded-md border border-control bg-surface px-2"
                  />
                </label>
                <button
                  disabled={busy}
                  class="min-h-11 rounded-md bg-accent px-3 text-surface disabled:opacity-50"
                >
                  {t("users.savePassword")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onclick={closePassword}
                  class="min-h-11 rounded-md border border-control px-3 disabled:opacity-50"
                >
                  {t("common.cancel")}
                </button>
                <p
                  id={`password-help-${u.id}`}
                  class="text-xs text-muted sm:col-span-3"
                >
                  {passwordHint(passwordPolicy.minLength)}
                </p>
                {#if passwordError}<p
                    id={`password-error-${u.id}`}
                    role="alert"
                    class="text-sm text-danger sm:col-span-3"
                  >
                    {passwordError}
                  </p>{/if}
              </form>
            {/if}
          </div>
          <div
            role="cell"
            class="flex flex-wrap items-center gap-2 sm:w-36 sm:shrink-0"
          >
            {#if u.is_active}
              {#if passwordPolicy.local}
                <button
                  type="button"
                  disabled={busy}
                  onclick={() => openPassword(u)}
                  aria-label={t("users.changePassword", {
                    name: u.display_name,
                  })}
                  title={t("users.changePassword", { name: u.display_name })}
                  class="grid h-8 w-8 place-items-center rounded-md border border-control disabled:opacity-50"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    class="size-5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path
                      d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"
                    />
                    <path d="m21 2-9.6 9.6" />
                    <circle cx="7.5" cy="15.5" r="5.5" />
                  </svg>
                </button>
              {/if}
              <button
                type="button"
                disabled={busy}
                onclick={() => confirmDeactivate(u)}
                aria-label={t("users.deactivate", { name: u.display_name })}
                title={t("users.deactivate", { name: u.display_name })}
                class="grid h-8 w-8 place-items-center rounded-md border border-control disabled:opacity-50"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  class="size-5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <line x1="17" x2="22" y1="8" y2="13" />
                  <line x1="22" x2="17" y1="8" y2="13" />
                </svg>
              </button>
            {:else}
              <span class="text-muted">{t("users.deactivatedState")}</span>
              <button
                type="button"
                disabled={busy}
                onclick={() => reactivate(u)}
                aria-label={t("users.reactivate", { name: u.display_name })}
                title={t("users.reactivate", { name: u.display_name })}
                class="grid min-h-11 min-w-11 place-items-center rounded-md border border-control disabled:opacity-50"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  class="size-5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <polyline points="16 11 18 13 22 9" />
                </svg>
              </button>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  </div>
  <form onsubmit={addUser} class="mt-6 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
    <label class="text-sm">
      {t("users.username")}<input
        bind:value={username}
        required
        autocomplete="off"
        class="mt-1 min-h-11 w-full rounded-md border border-control bg-surface px-2"
      />
    </label>
    <label class="text-sm">
      {t("users.password")}<input
        type="password"
        bind:value={password}
        required
        autocomplete="new-password"
        aria-describedby={addPasswordError
          ? "add-password-help add-password-error"
          : "add-password-help"}
        class="mt-1 min-h-11 w-full rounded-md border border-control bg-surface px-2"
      />
    </label>
    <button class="h-8 self-end rounded-md bg-accent px-3 text-surface">
      {t("users.addUser")}
    </button>
    <p id="add-password-help" class="text-xs text-muted sm:col-span-3">
      {passwordHint(passwordPolicy.minLength)}
    </p>
    {#if addPasswordError}<p
        id="add-password-error"
        role="alert"
        class="text-sm text-danger sm:col-span-3"
      >
        {addPasswordError}
      </p>{/if}
  </form>
</section>

<section aria-labelledby="groups-heading">
  <h2 id="groups-heading" class="mb-3 text-lg font-medium">
    {t("users.groupsHeading")}
  </h2>
  <div
    role="table"
    aria-label={t("users.groupsTable")}
    class="w-full text-left text-sm"
  >
    <div
      role="row"
      class="hidden gap-4 border-b border-border py-2 text-muted sm:flex"
    >
      <span role="columnheader" class="w-48 shrink-0 font-medium">
        {t("users.colName")}
      </span>
      <span role="columnheader" class="min-w-0 flex-1 font-medium">
        {t("users.colMembers")}
      </span>
      <span role="columnheader" class="w-28 shrink-0 font-medium">
        {t("users.colGroup")}
      </span>
    </div>
    <div role="rowgroup">
      {#each groups as g (g.id)}
        <div
          role="row"
          class="flex flex-col gap-2 border-b border-border py-3 sm:flex-row sm:items-start sm:gap-4"
        >
          <div role="cell" class="min-w-0 sm:w-48 sm:shrink-0">
            <div class="break-words font-medium">{g.name}</div>
            <div class="font-mono text-xs text-muted" title={g.id}>
              {g.id.slice(0, 8)}
            </div>
          </div>
          <div role="cell" class="min-w-0 sm:flex-1">
            <div class="flex flex-wrap">
              {#each g.members.filter((m) => m.source !== "local") as m (m.user_id)}
                <Pill
                  label={m.display_name}
                  note={m.is_active ? t("users.oidc") : t("users.deactivated")}
                />
              {/each}
            </div>
            <MultiSelect
              labels={selectLabels()}
              id={`members-${g.id}`}
              aria-label={t("users.membersOf", { name: g.name })}
              placeholder={t("users.addMember")}
              options={addableUsers(g).map((u) => ({
                label: u.display_name,
                value: u.id,
              }))}
              value={g.members
                .filter((m) => m.source === "local")
                .map((m) => ({
                  label: m.is_active
                    ? m.display_name
                    : t("users.memberDeactivated", { name: m.display_name }),
                  value: m.user_id,
                }))}
              on_add={({ option }) =>
                change(userById(option.value), g.name, true)}
              on_remove={({ option }) =>
                change(userById(option.value), g.name, false)}
            />
          </div>
          <div role="cell" class="sm:w-28 sm:shrink-0">
            <button
              type="button"
              disabled={busy || g.name === "Administrators"}
              aria-label={t("users.delete", { name: g.name })}
              title={g.name === "Administrators"
                ? t("users.administratorsProtected")
                : t("users.delete", { name: g.name })}
              onclick={() => confirmDeleteGroup(g)}
              class="grid h-8 w-8 place-items-center rounded-md border border-control disabled:opacity-50"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                class="size-5"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M3 6h18" />
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                <line x1="10" x2="10" y1="11" y2="17" />
                <line x1="14" x2="14" y1="11" y2="17" />
              </svg>
            </button>
          </div>
        </div>
      {/each}
    </div>
  </div>
  <form onsubmit={addGroup} class="mt-6 flex gap-2">
    <label class="flex-1 text-sm">
      {t("users.groupName")}<input
        bind:value={groupName}
        required
        class="mt-1 min-h-11 w-full rounded-md border border-control bg-surface px-2"
      />
    </label>
    <button class="h-8 self-end rounded-md bg-accent px-3 text-surface">
      {t("users.addGroupButton")}
    </button>
  </form>
</section>

<svelte:window
  onkeydown={(e) => {
    if (renaming && e.key === "Escape") closeRename();
  }}
/>

<ConfirmDialog bind:pending />
