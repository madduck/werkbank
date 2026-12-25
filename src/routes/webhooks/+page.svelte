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
  import { t } from "#lib/i18n/i18n.svelte";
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
    showToast(t("webhooks.saved", { name }));
    await load();
  }

  async function copySecret(secret: string) {
    try {
      await navigator.clipboard.writeText(secret);
      showToast(t("webhooks.copied"));
    } catch {
      showToast(t("webhooks.copyFailed"), "error");
    }
  }

  function confirmDelete(webhook: WebhookView) {
    const users = webhook.used_by.join(", ");
    pending = {
      title: t("webhooks.deleteTitle", { name: webhook.name }),
      message: users
        ? t("webhooks.deleteUsed", { users })
        : t("webhooks.deleteUnused"),
      confirmLabel: t("webhooks.delete"),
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
  const button = "min-h-11 rounded-md border border-control px-4 text-sm";
</script>

<svelte:head><title>{t("nav.webhooks")} · Werkbank</title></svelte:head>

<div class="mb-6 flex flex-wrap items-center justify-between gap-3">
  <h1 class="text-xl font-semibold">{t("nav.webhooks")}</h1>
  {#if status === "ready"}
    <button
      type="button"
      class={button}
      onclick={() => (editing = { webhook: null, name: "" })}
    >
      {t("webhooks.new")}
    </button>
  {/if}
</div>

{#if status === "off"}
  <p class="text-muted">
    {t("webhooks.off")}
  </p>
{:else if status === "failed"}
  <p role="alert">
    {t("webhooks.loadFailed")}
    <button type="button" class="underline" onclick={load}>
      {t("common.tryAgain")}
    </button>
  </p>
{:else if status === "ready"}
  <p class="mb-6 text-sm text-muted">
    {t("webhooks.intro")}
  </p>

  {#if created}
    {const { name, secret } = $derived(created)}
    <section
      aria-labelledby="secret-title"
      class="mb-8 space-y-3 rounded-md border border-accent p-4 text-sm"
    >
      <h2 id="secret-title" class="text-base font-semibold">
        {t("webhooks.secretOf", { name })}
      </h2>
      <p>
        {t("webhooks.secretHelp")}
      </p>
      <code class="block break-all">{secret}</code>
      <button type="button" class={button} onclick={() => copySecret(secret)}>
        {t("webhooks.copy")}
      </button>
      <button type="button" class={button} onclick={() => (created = null)}>
        {t("webhooks.done")}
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
        {t("webhooks.notSent")}
      </h2>
      <ul class="space-y-2">
        {#each missing as d (`${d.process}/${d.name}`)}
          <li
            class="flex flex-wrap items-center justify-between gap-3 border-b border-border py-2"
          >
            <span>
              {#if exists(d.name)}
                {t("webhooks.notAllowed", { process: d.process, name: d.name })}
              {:else}
                {t("webhooks.unknown", { process: d.process, name: d.name })}
              {/if}
            </span>
            {#if !exists(d.name)}
              <button
                type="button"
                class={button}
                aria-label={t("webhooks.createFor", {
                  name: d.name,
                  process: d.process,
                })}
                onclick={() => (editing = { webhook: null, name: d.name })}
              >
                {t("webhooks.createIt")}
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if webhooks.length === 0}
    <p class="text-muted">{t("webhooks.none")}</p>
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
              <span class="text-muted">
                {t("webhooks.onlyFor", { process: w.process })}
              </span>
            {/if}
          </p>
          {#if w.description}<p>{w.description}</p>{/if}
          <p class="break-all text-muted">{w.url}</p>
          <p class="text-muted">
            {w.used_by.length > 0
              ? t("webhooks.usedBy", { users: w.used_by.join(", ") })
              : t("webhooks.notUsed")}
          </p>
        </div>
        <div class="flex gap-2">
          <button
            type="button"
            class={button}
            aria-label={t("webhooks.changeNamed", { name: w.name })}
            onclick={() => {
              editing = { webhook: w, name: w.name };
              scrollTo({ top: 0 });
            }}
          >
            {t("webhooks.change")}
          </button>
          <button
            type="button"
            class={button}
            aria-label={t("webhooks.deleteNamed", { name: w.name })}
            onclick={() => confirmDelete(w)}
          >
            {t("webhooks.delete")}
          </button>
        </div>
      </li>
    {/each}
  </ul>
{/if}

<ConfirmDialog bind:pending />
