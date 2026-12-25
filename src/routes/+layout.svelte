<script lang="ts">
  import "../app.css";
  import { onMount, type Snippet } from "svelte";
  import { AuthRequiredError } from "#lib/api/client";
  import { getMe, listTasks, logout } from "#lib/api/endpoints";
  import { asset } from "$app/paths";
  import { page } from "$app/state";
  import { redirectToLogin, SIGN_IN_PATH } from "#lib/api/auth";
  import type { CurrentUser } from "#lib/api/types";
  import { i18n, t } from "#lib/i18n/i18n.svelte";
  import { connection } from "#lib/live/connection.svelte";
  import { startUpdates, stopUpdates, subscribe } from "#lib/live/socket";
  import { coalesce } from "#lib/live/updates";
  import { noteTasks, unread } from "#lib/live/unread.svelte";
  import Preferences from "#lib/Preferences.svelte";
  import { forgetSettings, loadSettings } from "#lib/synced-settings";
  import SideNav from "#lib/nav/SideNav.svelte";
  import Toaster from "#lib/Toaster.svelte";

  let { children }: { children: Snippet } = $props();
  let me = $state<CurrentUser | null>(null);
  /** The editor needs the whole width. */
  const wide = $derived(page.route.id?.startsWith("/definitions/") ?? false);
  // Keeps the document language, which screen readers use, in step with the chosen language.
  $effect(() => {
    document.documentElement.lang = i18n.current;
  });
  // The dashboard lists the tasks, so opening it clears the dot.
  $effect(() => {
    if (page.url.pathname === "/") unread.tasks = false;
  });

  // Runs on connect and on every notice. A failed read is retried by the next notice.
  const checkTasks = coalesce(async () => {
    try {
      const list = await listTasks();
      noteTasks(
        list.items.map((task) => task.id),
        page.url.pathname === "/",
      );
    } catch {
      // The dashboard reports load errors itself.
    }
  });

  onMount(async () => {
    // The sign-in page is public, and must not call `me` and redirect to itself.
    if (window.location.pathname === SIGN_IN_PATH) return;
    try {
      me = await getMe();
      startUpdates();
      subscribe({ onConnect: checkTasks, onNotice: checkTasks });
      void loadSettings(me);
    } catch (e) {
      if (e instanceof AuthRequiredError) redirectToLogin();
    }
  });

  async function signOut() {
    stopUpdates();
    try {
      await logout();
    } catch {
      // The cookies may already be gone. Either way the sign-in page is shown next.
    }
    forgetSettings();
    window.location.assign(`${SIGN_IN_PATH}?signed_out=1`);
  }
</script>

<div class="flex min-h-dvh">
  {#if me}
    <SideNav
      user={me}
      connectionState={connection.state}
      unreadTasks={unread.tasks}
    />
  {/if}
  <div class="flex min-w-0 flex-1 flex-col">
    <header class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <!-- With the side pane, the brand lives there. -->
      {#if !me}
        <a href="/" class="flex items-center gap-2 font-semibold">
          <img src={asset("logo.svg")} alt="" class="size-7" />
          Werkbank
        </a>
      {/if}
      <div class="ms-auto">
        <Preferences
          name={me?.display_name ?? null}
          canChangePassword={me?.has_local_password ?? false}
          onSignOut={me ? signOut : undefined}
        />
      </div>
    </header>
    <main class="mx-auto w-full min-w-0 flex-1 p-4 {wide ? '' : 'max-w-3xl'}">
      {@render children()}
    </main>
  </div>
</div>

<Toaster />
