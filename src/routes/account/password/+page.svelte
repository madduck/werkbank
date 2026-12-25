<script lang="ts">
  import { onMount } from "svelte";
  import { AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getMe, setPassword } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import type { CurrentUser } from "#lib/api/types";
  import { passwordChangeMessage } from "#lib/account-password";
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
  import { showToast } from "#lib/toast.svelte";

  let me = $state<CurrentUser | null>(null);
  let currentPassword = $state("");
  let newPassword = $state("");
  let repeatPassword = $state("");
  let busy = $state(false);
  /** Shown under the form when a submit is blocked or refused. */
  let error = $state("");
  let attempt: Attempt | null = null;

  onMount(async () => {
    loadPasswordMinimum();
    try {
      me = await getMe();
    } catch (e) {
      if (e instanceof AuthRequiredError) redirectToLogin();
      else error = t("error.generic");
    }
  });

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!me) return;
    const minimum = passwordPolicy.minLength;
    error =
      minimum !== null && passwordTooShort(newPassword, minimum)
        ? passwordTooShortMessage(minimum)
        : newPassword !== repeatPassword
          ? t("account.password.mismatch")
          : "";
    if (error) return;
    busy = true;
    // The passwords stay in memory only, as on the administration page.
    attempt = attemptFor(
      attempt,
      JSON.stringify({ current: currentPassword, password: newPassword }),
    );
    try {
      await setPassword(me.id, newPassword, attempt.key, currentPassword);
      // The engine keeps this session signed in and ends the others.
      currentPassword = "";
      newPassword = "";
      repeatPassword = "";
      attempt = null;
      error = "";
      showToast(t("account.password.saved"));
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      error = t(passwordChangeMessage(e));
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>{t("account.password.title")} · Werkbank</title>
</svelte:head>

<div class="mx-auto max-w-sm space-y-6">
  <h1 class="text-xl font-semibold">{t("account.password.title")}</h1>

  {#if me && !me.has_local_password}
    <p class="text-muted">{t("account.password.unavailable")}</p>
  {:else if me}
    <form onsubmit={submit} class="space-y-4">
      <label class="block text-sm font-medium">
        {t("account.password.current")}
        <input
          name="current_password"
          type="password"
          bind:value={currentPassword}
          required
          autocomplete="current-password"
          disabled={busy}
          class="mt-1 w-full rounded-md border border-control bg-surface px-3 py-2 text-fg"
        />
      </label>
      <label class="block text-sm font-medium">
        {t("account.password.new")}
        <input
          name="new_password"
          type="password"
          bind:value={newPassword}
          required
          maxlength="4096"
          autocomplete="new-password"
          disabled={busy}
          aria-describedby="new-password-help"
          class="mt-1 w-full rounded-md border border-control bg-surface px-3 py-2 text-fg"
        />
        <span id="new-password-help" class="mt-1 block text-xs text-muted">
          {passwordHint(passwordPolicy.minLength)}
        </span>
      </label>
      <label class="block text-sm font-medium">
        {t("account.password.repeat")}
        <input
          name="repeat_password"
          type="password"
          bind:value={repeatPassword}
          required
          maxlength="4096"
          autocomplete="new-password"
          disabled={busy}
          class="mt-1 w-full rounded-md border border-control bg-surface px-3 py-2 text-fg"
        />
      </label>
      {#if error}
        <p role="alert" class="text-sm text-danger">{error}</p>
      {/if}
      <button
        type="submit"
        disabled={busy}
        class="w-full rounded-md bg-accent px-4 py-2 font-medium text-surface disabled:opacity-50"
      >
        {busy ? t("common.working") : t("account.password.save")}
      </button>
    </form>
  {:else if !error}
    <p class="text-muted">{t("common.loading")}</p>
  {/if}
</div>
