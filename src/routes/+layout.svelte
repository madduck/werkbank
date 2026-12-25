<script lang="ts">
  import "../app.css";
  import { onMount, type Snippet } from "svelte";
  import { AuthRequiredError } from "#lib/api/client";
  import { getMe, logout } from "#lib/api/endpoints";
  import { asset } from "$app/paths";
  import { page } from "$app/state";
  import { canEditDefinitions } from "#lib/definitions";
  import { redirectToLogin, SIGN_IN_PATH } from "#lib/api/auth";
  import type { CurrentUser } from "#lib/api/types";
  import { connectionLabel } from "#lib/live/connection";
  import { i18n, t } from "#lib/i18n/i18n.svelte";
  import LocaleSwitcher from "#lib/i18n/LocaleSwitcher.svelte";
  import { connection } from "#lib/live/connection.svelte";
  import { startUpdates, stopUpdates } from "#lib/live/socket";
  import ThemeSwitcher from "#lib/theme/ThemeSwitcher.svelte";
  import ToastDuration from "#lib/ToastDuration.svelte";
  import Toaster from "#lib/Toaster.svelte";

  let { children }: { children: Snippet } = $props();
  let me = $state<CurrentUser | null>(null);
  /** The editor needs the whole width. */
  const wide = $derived(page.route.id?.startsWith("/definitions/") ?? false);
  // Keeps the document language, which screen readers use, in step with the chosen language.
  $effect(() => {
    document.documentElement.lang = i18n.current;
  });

  onMount(async () => {
    // The sign-in page is public, and must not call `me` and redirect to itself.
    if (window.location.pathname === SIGN_IN_PATH) return;
    try {
      me = await getMe();
      startUpdates();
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
    window.location.assign(`${SIGN_IN_PATH}?signed_out=1`);
  }
</script>

<header
  class="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3"
>
  <a href="/" class="flex items-center gap-2 font-semibold">
    <img src={asset("logo.svg")} alt="" class="size-7" />
    Werkbank
  </a>
  <div class="flex flex-wrap items-center gap-3">
    <ThemeSwitcher />
    <LocaleSwitcher />
    <ToastDuration />
    {#if me}
      {#if canEditDefinitions(me)}<a
          href="/definitions"
          class="text-sm underline underline-offset-2"
        >
          {t("nav.processes")}
        </a>
        <a href="/webhooks" class="text-sm underline underline-offset-2">
          {t("nav.webhooks")}
        </a>{/if}
      {#if me.is_admin}<a
          href="/admin"
          class="text-sm underline underline-offset-2"
        >
          {t("nav.admin")}
        </a>{/if}
      <span class="text-sm text-muted">
        {t("nav.liveUpdates", { state: connectionLabel(connection.state) })}
      </span>
      <span class="text-sm text-muted">{me.display_name}</span>
      <button
        type="button"
        onclick={signOut}
        class="text-sm underline underline-offset-2"
      >
        {t("nav.signOut")}
      </button>
    {/if}
  </div>
</header>

<main class="mx-auto p-4 {wide ? '' : 'max-w-3xl'}">
  {@render children()}
</main>

<Toaster />
