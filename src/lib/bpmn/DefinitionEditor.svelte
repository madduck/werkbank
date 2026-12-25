<script lang="ts">
  import { onMount } from "svelte";
  import { beforeNavigate, goto } from "$app/navigation";
  import { AuthRequiredError } from "#lib/api/client";
  import { deployDefinition, validateDefinition } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import type { DefinitionView } from "#lib/api/types";
  import { i18n, t } from "#lib/i18n/i18n.svelte";
  import { showToast } from "#lib/toast.svelte";
  import type { Editor } from "./modeler";
  import PropertiesPanel from "./PropertiesPanel.svelte";
  import { definitionFault, type Fault } from "./problems";

  /** `base` is the deployed version to edit, or null for a new process. */
  let { base, source }: { base: DefinitionView | null; source: string } =
    $props();

  const CHECK_DELAY = 600;
  let canvas: HTMLDivElement;
  let editor = $state.raw<Editor | null>(null);
  let dirty = $state(false);
  let deploying = $state(false);
  let check = $state<"running" | "ok" | "faulty" | "failed">("running");
  let fault = $state<Fault | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Counts edits, so the answer to an older check is ignored. */
  let edits = 0;
  let attempt: Attempt | null = null;
  let selected = $state<string | null>(null);
  /** Goes up with every edit, so the panel reads the definition again. */
  let revision = $state(0);
  /** Goes up with every load, so the panel starts its rows again. */
  let loaded = $state(0);

  const baseRef = $derived(base?.id ?? "none");

  function changed() {
    dirty = true;
    revision += 1;
    scheduleCheck();
  }

  function scheduleCheck() {
    edits += 1;
    check = "running";
    clearTimeout(timer);
    timer = setTimeout(runCheck, CHECK_DELAY);
  }

  function showFault(found: Fault | null) {
    fault = found;
    editor?.mark(found?.elementId ?? null);
  }

  async function runCheck() {
    if (!editor) return;
    const checked = edits;
    try {
      await validateDefinition(await editor.xml(), baseRef);
      if (checked !== edits) return;
      showFault(null);
      check = "ok";
    } catch (e) {
      if (checked !== edits) return;
      // Signing in would lose the work, so an ended session is only reported.
      const found = definitionFault(e);
      showFault(found);
      check = found ? "faulty" : "failed";
    }
  }

  async function open(xml: string) {
    if (!editor) return;
    try {
      const warnings = await editor.load(xml);
      if (warnings.length > 0) showToast(t("designer.partlyRead"), "error");
      selected = null;
      revision += 1;
      loaded += 1;
      scheduleCheck();
    } catch {
      showToast(t("designer.notBpmn"), "error");
    }
  }

  async function openFile(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (dirty && !confirm(t("designer.confirmReplace"))) return;
    await open(await file.text());
    dirty = true;
  }

  async function download() {
    if (!editor) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([await editor.xml()], { type: "application/bpmn+xml" }),
    );
    link.download = `${base?.name ?? "process"}.bpmn`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function deploy() {
    if (!editor) return;
    deploying = true;
    try {
      const xml = await editor.xml();
      attempt = attemptFor(attempt, xml);
      const deployed = await deployDefinition(xml, baseRef, attempt.key);
      dirty = false;
      showToast(
        t("designer.deployed", {
          name: deployed.name,
          version: deployed.version,
        }),
      );
      if (deployed.unbound_webhooks?.length)
        showToast(
          t("designer.unbound", {
            names: deployed.unbound_webhooks.join(", "),
          }),
          "warning",
        );
      await goto("/definitions");
    } catch (e) {
      // Discard a check that is still running: this answer is newer.
      edits += 1;
      clearTimeout(timer);
      // Shown in the status line, because a toast would cover the Download button.
      showFault(
        definitionFault(e) ?? {
          message:
            e instanceof AuthRequiredError
              ? t("designer.sessionEnded")
              : t("designer.deployFailed"),
          elementId: null,
        },
      );
      check = "faulty";
    } finally {
      deploying = false;
    }
  }

  beforeNavigate((navigation) => {
    if (!dirty) return;
    // Leaving the site: the browser shows its own question when cancelled.
    if (navigation.willUnload || !confirm(t("designer.confirmLeave")))
      navigation.cancel();
  });

  // bpmn-js sets the texts of its buttons once, so they are set again for another language.
  $effect(() => {
    void i18n.current;
    editor?.relabel();
  });

  onMount(() => {
    let closed = false;
    (async () => {
      const { createEditor } = await import("./modeler");
      if (closed) return;
      editor = createEditor(canvas, {
        onChange: changed,
        onSelect: (id) => (selected = id),
      });
      await open(source);
    })().catch(() => showToast(t("designer.editorFailed"), "error"));
    return () => {
      closed = true;
      clearTimeout(timer);
      editor?.destroy();
    };
  });

  /**
   * Leaves the focus in the canvas when a button is pressed. Otherwise bpmn-js closes an open name
   * box and records that as an edit, and Undo would only undo that.
   */
  function keepCanvasFocus(event: MouseEvent) {
    if (canvas.contains(document.activeElement)) event.preventDefault();
  }

  const button =
    "min-h-11 rounded-md border border-control px-4 disabled:opacity-50";
</script>

<svelte:head>
  <title
    >{base
      ? t("designer.editNamed", { name: base.name })
      : t("designer.newProcess")} · Werkbank</title
  >
</svelte:head>

<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
  <h1 class="text-xl font-semibold">
    {base
      ? t("designer.editNamed", { name: base.name })
      : t("designer.newProcess")}
    {#if base}<span class="text-sm font-normal text-muted">
        {t("designer.basedOn", { version: base.version })}
      </span>{/if}
  </h1>
  <div class="flex flex-wrap gap-2 text-sm">
    <button
      type="button"
      class={button}
      onmousedown={keepCanvasFocus}
      onclick={() => editor?.undo()}
    >
      {t("designer.undo")}
    </button>
    <button
      type="button"
      class={button}
      onmousedown={keepCanvasFocus}
      onclick={() => editor?.redo()}
    >
      {t("designer.redo")}
    </button>
    <label
      class="{button} inline-flex cursor-pointer items-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent"
    >
      {t("designer.openFile")}
      <input
        type="file"
        accept=".bpmn,.xml"
        class="sr-only"
        onchange={openFile}
      />
    </label>
    <button type="button" class={button} onclick={download}>
      {t("designer.download")}
    </button>
    <button
      type="button"
      class="{button} border-accent! font-medium"
      disabled={!dirty || deploying}
      onclick={deploy}
    >
      {deploying ? t("designer.deploying") : t("designer.deploy")}
    </button>
  </div>
</div>

<div role="status" class="mb-3 min-h-11 text-sm">
  {#if check === "running"}
    <p class="py-3 text-muted">{t("designer.checking")}</p>
  {:else if check === "ok"}
    <p class="py-3 text-muted">{t("designer.valid")}</p>
  {:else if check === "failed"}
    <p class="py-3">
      {t("designer.checkFailed")}
      <button type="button" class="underline" onclick={scheduleCheck}>
        {t("common.tryAgain")}
      </button>
    </p>
  {:else if fault}
    <p class="py-3 text-danger">
      {fault.message}
      {#if fault.elementId}
        {let step = $derived(fault.elementId)}
        <button
          type="button"
          class="underline"
          onclick={() => editor?.reveal(step)}
        >
          {t("designer.showWhere")}
        </button>
      {/if}
    </p>
  {/if}
</div>

<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
  <div
    bind:this={canvas}
    role="region"
    aria-label={t("designer.canvas")}
    class="bpmn-canvas h-[36rem] overflow-hidden rounded-md border border-border bg-paper lg:h-[calc(100dvh-14rem)]"
  ></div>
  {#if editor && revision > 0}
    <PropertiesPanel
      {editor}
      {selected}
      {revision}
      {loaded}
      nameLocked={base !== null}
    />
  {/if}
</div>
