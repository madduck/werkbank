<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { replaceState } from "$app/navigation";
  import { loginUrl, safeNext } from "#lib/api/auth";
  import { localLogin, type LocalLoginResult } from "#lib/api/local-login";
  import { getSignInMethods } from "#lib/api/endpoints";
  import type { SignInMethods } from "#lib/api/types";
  import type { MessageKey } from "#lib/i18n/en";
  import { t } from "#lib/i18n/i18n.svelte";
  import { showToast } from "#lib/toast.svelte";

  const next = $derived(safeNext(page.url.searchParams.get("next")));
  const signedOut = $derived(page.url.searchParams.has("signed_out"));

  /** What the engine offers. Null until it has answered. */
  let methods = $state<SignInMethods | null>(null);
  let loadFailed = $state(false);
  let username = $state("");
  let password = $state("");
  let busy = $state(false);

  const messages: Record<Exclude<LocalLoginResult, "ok">, MessageKey> = {
    invalid: "login.invalid",
    rate_limited: "login.rateLimited",
    failed: "login.failed",
  };

  /** Why single sign-on failed, by the code that the engine puts in the address (ADR-0122). */
  const signOnErrors: Record<string, MessageKey> = {
    cancelled: "login.cancelled",
    refused: "login.refused",
    unavailable: "login.unavailable",
    expired: "login.expired",
  };

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    const result = await localLogin(username, password);
    // The password is not kept once it has been sent.
    password = "";
    busy = false;
    if (result === "ok") {
      // A full load, so the application reads the new session from scratch.
      window.location.assign(next);
    } else {
      showToast(t(messages[result]), "error");
    }
  }

  // Shown once, on mount. As an effect it would loop, for the same reason as the dashboard.
  onMount(() => {
    getSignInMethods().then(
      (m) => (methods = m),
      () => (loadFailed = true),
    );
    const error = page.url.searchParams.get("login_error");
    if (!signedOut && error === null) return;
    if (error === null) showToast(t("login.signedOut"));
    else
      showToast(
        t(signOnErrors[error] ?? "login.failed"),
        error === "cancelled" ? "status" : "error",
      );
    const url = new URL(page.url.href);
    url.searchParams.delete("signed_out");
    url.searchParams.delete("login_error");
    replaceState(url, page.state);
  });
</script>

<svelte:head><title>{t("login.title")} · Werkbank</title></svelte:head>

<div class="mx-auto max-w-sm space-y-6">
  <h1 class="text-xl font-semibold">{t("login.title")}</h1>

  {#if methods?.oidc}
    <a
      href={loginUrl(next)}
      class="block rounded-md border border-control px-4 py-2 text-center font-medium"
    >
      {t("login.sso")}
    </a>
  {/if}

  {#if methods?.local}
    <form onsubmit={submit} class="space-y-4">
      <label class="block text-sm font-medium">
        {t("login.username")}
        <input
          name="username"
          bind:value={username}
          required
          autocomplete="username"
          disabled={busy}
          class="mt-1 w-full rounded-md border border-control bg-surface px-3 py-2 text-fg"
        />
      </label>
      <label class="block text-sm font-medium">
        {t("login.password")}
        <input
          name="password"
          type="password"
          bind:value={password}
          required
          autocomplete="current-password"
          disabled={busy}
          class="mt-1 w-full rounded-md border border-control bg-surface px-3 py-2 text-fg"
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        class="w-full rounded-md bg-accent px-4 py-2 font-medium text-surface disabled:opacity-50"
      >
        {busy ? t("login.signingIn") : t("login.submit")}
      </button>
    </form>
  {/if}

  {#if loadFailed}
    <p role="alert" class="text-danger">{t("login.loadFailed")}</p>
  {:else if !methods}
    <p class="text-muted">{t("common.loading")}</p>
  {:else if !methods.oidc && !methods.local}
    <p role="alert" class="text-danger">{t("login.noMethod")}</p>
  {/if}
</div>
