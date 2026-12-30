<script lang="ts">
  import { AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getDefinitionXml } from "#lib/api/endpoints";
  import { diagramFailure } from "#lib/bpmn/errors";
  import type { Diagram } from "#lib/bpmn/viewer";
  import { overviewMarks, overviewSteps } from "#lib/bpmn/overview";
  import type { RunProgress, RunView } from "#lib/api/types";
  import { t } from "#lib/i18n/i18n.svelte";

  /** The process of the run, and how far the run has come. */
  let { run, progress }: { run: RunView; progress: RunProgress | null } =
    $props();
  const definitionId = $derived(run.definition_id);

  let canvas = $state<HTMLDivElement | null>(null);
  let diagram = $state<Diagram | null>(null);
  let message = $state("");
  /** The width that the diagram may use, in pixels. */
  let room = $state(0);

  // A version is immutable, so the diagram is drawn once for each definition.
  $effect(() => {
    const el = canvas;
    const id = definitionId;
    if (!el) return;
    let drawn: Diagram | null = null;
    let gone = false;
    diagram = null;
    message = "";
    (async () => {
      let source: string;
      try {
        source = await getDefinitionXml(id);
      } catch (e) {
        if (e instanceof AuthRequiredError) return redirectToLogin();
        message = diagramFailure("load", e);
        return;
      }
      try {
        // Loaded on demand, so the bpmn-js code is not part of the rest of the page.
        const { drawDiagram, PAGE_COLOURS } = await import("#lib/bpmn/viewer");
        drawn = await drawDiagram(el, source, PAGE_COLOURS);
      } catch (e) {
        message = diagramFailure("draw", e);
        return;
      }
      // The page may have moved on while the diagram was loading.
      if (gone) return drawn.destroy();
      diagram = drawn;
    })();
    return () => {
      gone = true;
      drawn?.destroy();
      diagram = null;
    };
  });

  // Runs on every change of the run, and once the diagram is drawn.
  $effect(() => {
    if (progress) diagram?.mark(overviewMarks(diagram.graph, progress, run));
  });

  $effect(() => {
    if (room) diagram?.fit(room);
  });

  /** Keeps the picture still. Without a frame, a drag or the wheel would move the process out of sight. */
  $effect(() => {
    if (diagram)
      canvas?.querySelector(".djs-container")?.setAttribute("inert", "");
  });
</script>

<!-- A process is often wider than the text column, so it may use the width of the page. -->
<section
  aria-label={t("run.overview.heading")}
  bind:clientWidth={room}
  class="relative left-1/2 mb-8 w-[calc(100cqw-2rem)] -translate-x-1/2 text-center text-sm text-muted"
>
  <div
    bind:this={canvas}
    class={["process-overview mx-auto h-32 w-full", { hidden: message }]}
  ></div>
  {#if message}
    <p role="alert" class="text-danger">{message}</p>
  {:else if !diagram}
    <p>{t("definitions.loadingDiagram")}</p>
  {/if}
  {#if progress}
    <!-- The diagram tells the steps apart by colour only, and screen readers skip it. -->
    <ul class="sr-only">
      {#each overviewSteps(progress) as step (step.id)}
        <li>{step.name}: {t(step.state)}</li>
      {/each}
    </ul>
  {/if}
</section>
