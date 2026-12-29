<script lang="ts">
  import { onMount, tick } from "svelte";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import {
    downloadBundle,
    getDefinition,
    getDefinitionXml,
  } from "#lib/api/endpoints";
  import { diagramFailure } from "#lib/bpmn/errors";
  import { t } from "#lib/i18n/i18n.svelte";
  import StartRunForm from "#lib/StartRunForm.svelte";
  import type { DefinitionView } from "#lib/api/types";
  import { showToast } from "#lib/toast.svelte";

  let definition = $state<DefinitionView | null>(null);
  let failed = $state(false);
  let xml = $state<string | null>(null);
  let canvas = $state<HTMLDivElement | null>(null);
  let diagramReady = $state(false);
  let diagramFailed = $state(false);
  let destroyDiagram: (() => void) | null = null;
  let unmounted = false;

  /** Draws the stored BPMN read-only. A failure shows here and leaves the rest of the page working. */
  async function showDiagram(el: HTMLDivElement) {
    diagramFailed = false;
    let source: string;
    try {
      source = await getDefinitionXml(page.params.id ?? "");
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      diagramFailed = true;
      showToast(diagramFailure("load", e), "error");
      return;
    }
    try {
      // Loaded on demand, so the bpmn-js code is not part of the admin list.
      const { drawDiagram } = await import("#lib/bpmn/viewer");
      const diagram = await drawDiagram(el, source);
      // The page may have been left while the diagram was loading.
      if (unmounted) return diagram.destroy();
      destroyDiagram = diagram.destroy;
      diagramReady = true;
    } catch (e) {
      diagramFailed = true;
      showToast(diagramFailure("draw", e), "error");
    }
  }

  function fileFailure(e: unknown): void {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    showToast(
      e instanceof ApiError ? e.message : t("definitions.fileFailed"),
      "error",
    );
  }

  async function showXml() {
    try {
      xml = await getDefinitionXml(page.params.id ?? "");
    } catch (e) {
      fileFailure(e);
    }
  }

  async function saveBundle() {
    try {
      const blob = await downloadBundle(page.params.id ?? "");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${definition?.name ?? "definition"}-v${definition?.version ?? ""}.zip`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (e) {
      fileFailure(e);
    }
  }

  async function loadDefinition() {
    try {
      definition = await getDefinition(page.params.id ?? "");
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      failed = true;
      showToast(
        e instanceof ApiError && e.status === 404
          ? t("definitions.notFound")
          : t("definitions.loadOneFailed"),
        "error",
      );
      return;
    }
    // The canvas exists only once the definition is on screen.
    await tick();
    if (canvas) showDiagram(canvas);
  }

  onMount(() => {
    loadDefinition();
    return () => {
      unmounted = true;
      destroyDiagram?.();
    };
  });
</script>

{#if !definition}
  {#if !failed}<p class="text-muted">{t("common.loading")}</p>{/if}
{:else}
  <h2 class="text-lg font-medium">
    {t("definitions.version", {
      name: definition.name,
      version: definition.version,
    })}
  </h2>
  <dl class="mt-3 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
    <dt class="text-muted">{t("definitions.start")}</dt>
    <dd>
      {definition.start_kind}{definition.start_ref
        ? ` · ${definition.start_ref}`
        : ""}
    </dd>
    <dt class="text-muted">{t("definitions.bundle")}</dt>
    <dd class="font-mono">{definition.bundle_hash.slice(0, 12)}</dd>
    <dt class="text-muted">{t("definitions.participants")}</dt>
    <dd>
      {#if Object.keys(definition.participants).length === 0}
        {t("definitions.noneDeclared")}
      {:else}
        <ul>
          {#each Object.entries(definition.participants) as [name, kind] (name)}
            <li>{name} <span class="text-muted">({kind})</span></li>
          {/each}
        </ul>
      {/if}
    </dd>
  </dl>

  <section class="mt-8" aria-labelledby="diagram-heading">
    <h3 id="diagram-heading" class="mb-3 font-medium">
      {t("definitions.diagramHeading")}
    </h3>
    <p class="mb-3 text-sm text-muted">
      {t("definitions.readOnlyPrefix")}
      <a
        href={`/definitions/${definition.id}/edit`}
        class="underline underline-offset-2"
      >
        {t("definitions.editProcess")}
      </a>.
    </p>
    <div
      bind:this={canvas}
      class={[
        "bpmn-canvas h-[28rem] w-full overflow-hidden rounded-md border border-border bg-paper",
        { hidden: diagramFailed },
      ]}
    ></div>
    {#if !diagramReady && !diagramFailed}
      <p class="mt-3 text-sm text-muted">{t("definitions.loadingDiagram")}</p>
    {/if}
  </section>

  <section class="mt-8" aria-labelledby="files-heading">
    <h3 id="files-heading" class="mb-3 font-medium">
      {t("definitions.storedFiles")}
    </h3>
    <div class="flex flex-wrap gap-3">
      <button
        type="button"
        onclick={saveBundle}
        class="min-h-11 rounded-md border border-control px-4"
      >
        {t("definitions.downloadBundle")}
      </button>
      <button
        type="button"
        onclick={showXml}
        class="min-h-11 rounded-md border border-control px-4"
      >
        {t("definitions.showBpmn")}
      </button>
    </div>
    {#if xml !== null}
      <pre
        class="mt-4 max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-surface p-3 font-mono text-xs">{xml}</pre>
    {/if}
  </section>

  <section class="mt-8" aria-labelledby="start-heading">
    <h3 id="start-heading" class="mb-3 font-medium">
      {t("definitions.startRun")}
    </h3>
    <StartRunForm {definition} runsPath="/admin/runs" />
  </section>
{/if}
