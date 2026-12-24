<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { replaceState } from "$app/navigation";
  import { loginUrl, safeNext } from "#lib/api/auth";
  import { localLogin, type LocalLoginResult } from "#lib/api/local-login";
  import { AUTH_LOCAL, AUTH_SSO } from "#lib/config";
  import { showToast } from "#lib/toast.svelte";

  const next = $derived(safeNext(page.url.searchParams.get("next")));
  const signedOut = $derived(page.url.searchParams.has("signed_out"));

  let username = $state("");
  let password = $state("");
  let busy = $state(false);

  const messages: Record<Exclude<LocalLoginResult, "ok">, string> = {
    invalid: "The username or password is not correct.",
    rate_limited: "Too many attempts. Wait a few minutes, then try again.",
    failed: "Sign-in failed. Try again.",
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
      showToast(messages[result], "error");
    }
  }

  // Shown once, on mount. As an effect it would loop, for the same reason as the dashboard.
  onMount(() => {
    if (!signedOut) return;
    showToast("You have signed out.");
    const url = new URL(page.url.href);
    url.searchParams.delete("signed_out");
    replaceState(url, page.state);
  });
</script>

<div class="mx-auto max-w-sm space-y-6">
  <h1 class="text-xl font-semibold">Sign in</h1>

  {#if AUTH_SSO}
    <a
      href={loginUrl(next)}
      class="block rounded-md border border-border px-4 py-2 text-center font-medium"
    >
      Sign in with single sign-on
    </a>
  {/if}

  {#if AUTH_LOCAL}
    <form onsubmit={submit} class="space-y-4">
      <label class="block text-sm font-medium">
        Username
        <input
          name="username"
          bind:value={username}
          required
          autocomplete="username"
          disabled={busy}
          class="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-fg"
        />
      </label>
      <label class="block text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          bind:value={password}
          required
          autocomplete="current-password"
          disabled={busy}
          class="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-fg"
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        class="w-full rounded-md bg-accent px-4 py-2 font-medium text-surface disabled:opacity-50"
      >
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  {/if}

  {#if !AUTH_SSO && !AUTH_LOCAL}
    <p role="alert" class="text-danger">
      No sign-in method is configured for this installation.
    </p>
  {/if}
</div>
