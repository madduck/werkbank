<script lang="ts">
  import { AuthRequiredError } from "#lib/api/client";
  import { saveWebhook } from "#lib/api/endpoints";
  import type { WebhookResult, WebhookView } from "#lib/api/types";
  import {
    blankValue,
    changeOf,
    draftOf,
    isMoved,
    keepsStored,
    webhookProblem,
  } from "#lib/webhooks";
  import WebhookValues from "./WebhookValues.svelte";

  let {
    webhook,
    name,
    processes,
    onSaved,
    onCancel,
  }: {
    /** The webhook to change, or null for a new one. */
    webhook: WebhookView | null;
    /** The suggested name of a new webhook. */
    name: string;
    processes: string[];
    onSaved: (saved: WebhookResult) => void;
    onCancel: () => void;
  } = $props();

  // The page shows a new form for each webhook, so the first values are the right ones.
  // svelte-ignore state_referenced_locally
  let draft = $state(draftOf(webhook, name));
  let busy = $state(false);
  let problem = $state("");

  const moved = $derived(webhook !== null && isMoved(webhook.url, draft.url));
  const hasStored = $derived(
    [draft.bearer, ...draft.headers, ...draft.query].some(
      (item) => item !== null && keepsStored(item, false),
    ),
  );
  const keepsToken = $derived(
    draft.bearer !== null && keepsStored(draft.bearer, moved),
  );

  async function save(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    problem = "";
    try {
      onSaved(
        await saveWebhook(draft.name.trim(), changeOf(draft), webhook === null),
      );
    } catch (e) {
      // Signing in would lose what was typed, so an ended session is only reported.
      problem =
        e instanceof AuthRequiredError
          ? "Your session has ended. Sign in again in another tab, then save."
          : webhookProblem(e);
    } finally {
      busy = false;
    }
  }

  const control =
    "min-h-11 w-full rounded-md border border-border bg-surface px-3 text-fg disabled:opacity-60";
</script>

<form
  onsubmit={save}
  class="mb-8 space-y-5 rounded-md border border-border p-4"
  aria-labelledby="webhook-form-title"
>
  <h2 id="webhook-form-title" class="text-base font-semibold">
    {webhook ? `Change ${webhook.name}` : "New webhook"}
  </h2>
  {#if webhook && webhook.used_by.length > 0}
    <p class="text-sm">
      Changes apply at once to {webhook.used_by.join(", ")}, also to runs in
      progress.
    </p>
  {/if}
  <label class="block text-sm">
    Name
    <input
      class={control}
      bind:value={draft.name}
      required
      pattern="[a-z][a-z0-9\-]*"
      maxlength="63"
      disabled={webhook !== null}
      autocomplete="off"
      aria-describedby="webhook-name-help"
    />
  </label>
  <p id="webhook-name-help" class="-mt-4 text-sm text-muted">
    Lower-case letters, digits and hyphens. Processes refer to this name, so it
    cannot change later.
  </p>
  <label class="block text-sm">
    Description
    <input class={control} bind:value={draft.description} maxlength="500" />
  </label>
  <label class="block text-sm">
    Address
    <input
      class={control}
      type="url"
      bind:value={draft.url}
      required
      pattern="https://.*"
      maxlength="2048"
      placeholder="https://"
      aria-describedby="webhook-url-help"
    />
  </label>
  <p id="webhook-url-help" class="-mt-4 text-sm text-muted">
    Every designer can read the address. Put tokens in the fields below. The
    receiver must answer within ten seconds, so use an asynchronous address if
    it offers one.
  </p>
  <label class="block text-sm">
    Who may use it
    <select class={control} bind:value={draft.process}>
      <option value="">Every process</option>
      {#each processes as p (p)}<option value={p}>Only {p}</option>{/each}
    </select>
  </label>

  {#if moved && hasStored}
    <p role="alert" class="text-sm text-danger">
      This is another host or port. Enter the secrets again or remove them. The
      engine does not send stored secrets to a new host.
    </p>
  {/if}
  <fieldset class="space-y-2">
    <legend class="mb-1 text-sm font-medium">Bearer token</legend>
    <label class="flex min-h-11 items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={draft.bearer !== null}
        onchange={(e) =>
          (draft.bearer = e.currentTarget.checked
            ? (draftOf(webhook).bearer ?? blankValue(true))
            : null)}
      />
      Send a bearer token
    </label>
    {#if draft.bearer}
      <label class="block text-sm">
        Token
        <input
          class={control}
          type="password"
          bind:value={draft.bearer.value}
          required={!keepsToken}
          maxlength="4096"
          placeholder={keepsToken ? "Stored. Type to replace it." : ""}
          autocomplete="off"
        />
      </label>
    {/if}
  </fieldset>
  <WebhookValues
    bind:items={draft.headers}
    title="Headers"
    singular="Header"
    {moved}
  />
  <WebhookValues
    bind:items={draft.query}
    title="Query parameters"
    singular="Parameter"
    {moved}
  />

  {#if problem}<p role="alert" class="text-sm text-danger">{problem}</p>{/if}
  <div class="flex gap-3 text-sm">
    <button
      type="submit"
      disabled={busy}
      class="min-h-11 rounded-md bg-accent px-4 font-medium text-surface disabled:opacity-50"
    >
      {busy ? "Saving…" : "Save"}
    </button>
    <button
      type="button"
      disabled={busy}
      onclick={onCancel}
      class="min-h-11 rounded-md border border-border px-4 disabled:opacity-50"
    >
      Cancel
    </button>
  </div>
</form>
