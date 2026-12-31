<script lang="ts">
  import { AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getDefinitionXml } from "#lib/api/endpoints";
  import { diagramFailure } from "#lib/bpmn/errors";
  import type { Diagram } from "#lib/bpmn/viewer";
  import { overviewMarks } from "#lib/bpmn/overview";
  import type { RunProgress, RunView } from "#lib/api/types";
  import { t } from "#lib/i18n/i18n.svelte";

  /**
   * The process of the run from top to bottom, and how far the run has come. `beside` is whether it is
   * next to the steps. Otherwise it is above them, folded until the reader opens it.
   */
  let {
    run,
    progress,
    beside,
  }: { run: RunView; progress: RunProgress | null; beside: boolean } = $props();
  /** The space above and below the pane, `top-4` twice. */
  const PANE_MARGIN = 32;
  const definitionId = $derived(run.definition_id);

  let canvas = $state<HTMLDivElement | null>(null);
  let diagram = $state<Diagram | null>(null);
  let message = $state("");
  /** The width that the diagram may use, in pixels. */
  let room = $state(0);
  let windowHeight = $state(0);
  let pane = $state<HTMLElement | null>(null);
  let open = $state(false);
  $effect(() => {
    open = beside;
  });
  /** bpmn-js needs a visible container, so the diagram waits until it is first shown. */
  let shown = $state(false);
  $effect(() => {
    if (open) shown = true;
  });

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
        const [{ drawDiagram, PAGE_COLOURS }, { withVerticalPositions }] =
          await Promise.all([
            import("#lib/bpmn/viewer"),
            import("#lib/bpmn/vertical"),
          ]);
        drawn = await drawDiagram(
          el,
          await withVerticalPositions(source),
          PAGE_COLOURS,
        );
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
    if (!diagram || !progress || !room) return;
    diagram.fit(room, windowHeight - PANE_MARGIN);
    diagram.mark(overviewMarks(diagram.graph, progress, run));
    // A long process scrolls in its pane. Only the pane may move, so this is not scrollIntoView.
    const current = canvas?.querySelector(".pw-current");
    if (!pane || !current) return;
    const step = current.getBoundingClientRect();
    const view = pane.getBoundingClientRect();
    pane.scrollTop += step.top + step.height / 2 - (view.top + view.height / 2);
  });

  /** Keeps the picture still. Without a frame, a drag or the wheel would move the process out of sight. */
  $effect(() => {
    if (diagram)
      canvas?.querySelector(".djs-container")?.setAttribute("inert", "");
  });
</script>

<svelte:window bind:innerHeight={windowHeight} />

<details
  bind:this={pane}
  bind:open
  class={beside
    ? "sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto [scrollbar-gutter:stable]"
    : "mb-6"}
>
  <summary
    class={[
      "min-h-11 cursor-pointer py-3 text-sm font-medium",
      { hidden: beside },
    ]}
  >
    {t("run.overview.heading")}
  </summary>
  <div bind:clientWidth={room} class="text-center text-sm text-muted">
    {#if shown}
      <!-- A picture for screen readers. The steps beside it say the same in words. -->
      <div
        bind:this={canvas}
        role="img"
        aria-label={t("run.overview.heading")}
        class={["process-overview mx-auto h-32 w-full", { hidden: message }]}
      ></div>
    {/if}
    {#if message}
      <p role="alert" class="text-danger">{message}</p>
    {:else if !diagram}
      <p>{t("definitions.loadingDiagram")}</p>
    {/if}
  </div>
</details>
