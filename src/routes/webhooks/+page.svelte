<script lang="ts">
  import { onMount } from "svelte";
  import ConfirmDialog, { type Pending } from "#lib/admin/ConfirmDialog.svelte";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import {
    deleteWebhook,
    listAllDefinitions,
    listAllWebhookDeclarations,
    listAllWebhooks,
  } from "#lib/api/endpoints";
  import type {
    WebhookDeclaration,
    WebhookResult,
    WebhookView,
  } from "#lib/api/types";
  import { latestVersions } from "#lib/definitions";
  import { showToast } from "#lib/toast.svelte";
  import { webhookProblem } from "#lib/webhooks";
  import WebhookForm from "#lib/WebhookForm.svelte";

  let webhooks = $state<WebhookView[]>([]);
  let missing = $state<WebhookDeclaration[]>([]);
  let processes = $state<string[]>([]);
  let status = $state<"loading" | "ready" | "off" | "failed">("loading");
  /** The open form: a webhook to change, or the suggested name of a new one. */
  let editing = $state<{ webhook: WebhookView | null; name: string } | null>(
    null,
  );
  /** The signing secret of a webhook that was just created. The engine sends it only once. */
  let created = $state<{ name: string; secret: string } | null>(null);
  let pending = $state<Pending | null>(null);

  async function load() {
    try {
      const [found, declared, definitions] = await Promise.all([
        listAllWebhooks(),
        listAllWebhookDeclarations(),
        listAllDefinitions(),
      ]);
      webhooks = found;
      missing = declared.filter((d) => d.status === "unbound");
      processes = latestVersions(definitions)
        .map((d) => d.name)
        .sort();
      status = "ready";
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      // The engine serves these routes only when it has a key for the secrets.
      status = e instanceof ApiError && e.status === 404 ? "off" : "failed";
    }
  }
  onMount(load);

  async function saved({ name, secret }: WebhookResult) {
    editing = null;
    created = secret ? { name, secret } : null;
    showToast(`${name} is saved.`);
    await load();
  }

  async function copySecret(secret: string) {
    try {
      await navigator.clipboard.writeText(secret);
      showToast("The secret is copied.");
    } catch {
      showToast("Could not copy. Select the secret and copy it.", "error");
    }
  }

  function confirmDelete(webhook: WebhookView) {
    const users = webhook.used_by.join(", ");
    pending = {
      title: `Delete ${webhook.name}?`,
      message: users
        ? `Used by ${users}. Their events are no longer sent, also for runs in progress. The secrets are deleted.`
        : "No process uses it. Its secrets are deleted.",
      confirmLabel: "Delete",
      run: async () => {
        try {
          await deleteWebhook(webhook.name);
        } catch (e) {
          if (e instanceof AuthRequiredError) redirectToLogin();
          else showToast(webhookProblem(e), "error");
          return false;
        }
        if (editing?.webhook?.name === webhook.name) editing = null;
        if (created?.name === webhook.name) created = null;
        await load();
        return true;
      },
    };
  }

  const exists = (name: string) => webhooks.some((w) => w.name === name);
  const button = "min-h-11 rounded-md border border-border px-4 text-sm";
</script>

<div class="mb-6 flex flex-wrap items-center justify-between gap-3">
  <h1 class="text-xl font-semibold">Webhooks</h1>
  {#if status === "ready"}
    <button
      type="button"
      class={button}
      onclick={() => (editing = { webhook: null, name: "" })}
    >
      New webhook
    </button>
  {/if}
</div>

{#if status === "off"}
  <p class="text-muted">
    Webhooks are turned off. The operator of the engine must set a key for the
    secrets first.
  </p>
{:else if status === "failed"}
  <p role="alert">
    Could not load the webhooks.
    <button type="button" class="underline" onclick={load}>Try again</button>
  </p>
{:else if status === "ready"}
  <p class="mb-6 text-sm text-muted">
    A webhook tells another system about events of a process. Processes choose
    webhooks by name, and several can use the same one.
  </p>

  {#if created}
    {const { name, secret } = $derived(created)}
    <section
      aria-labelledby="secret-title"
      class="mb-8 space-y-3 rounded-md border border-accent p-4 text-sm"
    >
      <h2 id="secret-title" class="text-base font-semibold">
        Signing secret of {name}
      </h2>
      <p>
        Give this secret to the receiver, so that it can check the signatures.
        It is not shown again.
      </p>
      <code class="block break-all">{secret}</code>
      <button type="button" class={button} onclick={() => copySecret(secret)}>
        Copy
      </button>
      <button type="button" class={button} onclick={() => (created = null)}>
        Done
      </button>
    </section>
  {/if}

  {#if editing}
    {#key editing}
      <WebhookForm
        webhook={editing.webhook}
        name={editing.name}
        {processes}
        onSaved={saved}
        onCancel={() => (editing = null)}
      />
    {/key}
  {/if}

  {#if missing.length > 0}
    <section aria-labelledby="missing-title" class="mb-8 text-sm">
      <h2 id="missing-title" class="mb-2 text-base font-semibold">
        Events that are not sent
      </h2>
      <ul class="space-y-2">
        {#each missing as d (`${d.process}/${d.name}`)}
          <li
            class="flex flex-wrap items-center justify-between gap-3 border-b border-border py-2"
          >
            <span>
              {#if exists(d.name)}
                {d.process} may not use the webhook {d.name}.
              {:else}
                {d.process} names the webhook {d.name}, which does not exist.
              {/if}
            </span>
            {#if !exists(d.name)}
              <button
                type="button"
                class={button}
                aria-label={`Create ${d.name} for ${d.process}`}
                onclick={() => (editing = { webhook: null, name: d.name })}
              >
                Create it
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if webhooks.length === 0}
    <p class="text-muted">There are no webhooks yet.</p>
  {/if}
  <ul class="space-y-2">
    {#each webhooks as w (w.name)}
      <li
        class="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 text-sm"
      >
        <div class="min-w-0 flex-1 space-y-1">
          <p>
            <span class="font-medium">{w.name}</span>
            {#if w.process}
              <span class="text-muted"> · only for {w.process}</span>
            {/if}
          </p>
          {#if w.description}<p>{w.description}</p>{/if}
          <p class="break-all text-muted">{w.url}</p>
          <p class="text-muted">
            {w.used_by.length > 0
              ? `Used by ${w.used_by.join(", ")}`
              : "Not used"}
          </p>
        </div>
        <div class="flex gap-2">
          <button
            type="button"
            class={button}
            aria-label={`Change ${w.name}`}
            onclick={() => {
              editing = { webhook: w, name: w.name };
              scrollTo({ top: 0 });
            }}
          >
            Change
          </button>
          <button
            type="button"
            class={button}
            aria-label={`Delete ${w.name}`}
            onclick={() => confirmDelete(w)}
          >
            Delete
          </button>
        </div>
      </li>
    {/each}
  </ul>
{/if}

<ConfirmDialog bind:pending />
