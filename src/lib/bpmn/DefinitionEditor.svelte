<script lang="ts">
  import { onMount } from "svelte";
  import { beforeNavigate, goto } from "$app/navigation";
  import { AuthRequiredError } from "#lib/api/client";
  import { deployDefinition, validateDefinition } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import type { DefinitionView } from "#lib/api/types";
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
      if (warnings.length > 0)
        showToast(
          "Some content of this file could not be read and will be missing if you deploy it.",
          "error",
        );
      selected = null;
      revision += 1;
      loaded += 1;
      scheduleCheck();
    } catch {
      showToast("This file could not be opened as a BPMN diagram.", "error");
    }
  }

  async function openFile(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (dirty && !confirm("Replace your changes with this file?")) return;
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
      showToast(`${deployed.name} version ${deployed.version} is deployed.`);
      if (deployed.unbound_webhooks?.length)
        showToast(
          `Events are not sent to ${deployed.unbound_webhooks.join(", ")}, because the process has no such webhook. See Webhooks.`,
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
              ? "Your session has ended. Download your work before you sign in again."
              : "Could not deploy. Your work is still here.",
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
    if (navigation.willUnload || !confirm("Leave and lose your changes?"))
      navigation.cancel();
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
    })().catch(() => showToast("Could not load the editor.", "error"));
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
    "min-h-11 rounded-md border border-border px-4 disabled:opacity-50";
</script>

<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
  <h1 class="text-xl font-semibold">
    {base ? `Edit ${base.name}` : "New process"}
    {#if base}<span class="text-sm font-normal text-muted">
        based on version {base.version}
      </span>{/if}
  </h1>
  <div class="flex flex-wrap gap-2 text-sm">
    <button
      type="button"
      class={button}
      onmousedown={keepCanvasFocus}
      onclick={() => editor?.undo()}
    >
      Undo
    </button>
    <button
      type="button"
      class={button}
      onmousedown={keepCanvasFocus}
      onclick={() => editor?.redo()}
    >
      Redo
    </button>
    <label
      class="{button} inline-flex cursor-pointer items-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent"
    >
      Open file
      <input
        type="file"
        accept=".bpmn,.xml"
        class="sr-only"
        onchange={openFile}
      />
    </label>
    <button type="button" class={button} onclick={download}>Download</button>
    <button
      type="button"
      class="{button} border-accent font-medium"
      disabled={!dirty || deploying}
      onclick={deploy}
    >
      {deploying ? "Deploying…" : "Deploy"}
    </button>
  </div>
</div>

<div role="status" class="mb-3 min-h-11 text-sm">
  {#if check === "running"}
    <p class="py-3 text-muted">Checking…</p>
  {:else if check === "ok"}
    <p class="py-3 text-muted">This definition can be deployed.</p>
  {:else if check === "failed"}
    <p class="py-3">
      Could not check the definition.
      <button type="button" class="underline" onclick={scheduleCheck}>
        Try again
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
          Show where
        </button>
      {/if}
    </p>
  {/if}
</div>

<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
  <div
    bind:this={canvas}
    role="region"
    aria-label="Process diagram"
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
