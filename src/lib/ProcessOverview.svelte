<script lang="ts">
  import { AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getDefinitionXml } from "#lib/api/endpoints";
  import { diagramFailure } from "#lib/bpmn/errors";
  import type { Diagram } from "#lib/bpmn/viewer";
  import type { StepMark } from "#lib/bpmn/overview";
  import { t } from "#lib/i18n/i18n.svelte";

  /** The process of the run. `marks` say how each step looks, by BPMN element ID. */
  let {
    definitionId,
    marks,
  }: { definitionId: string; marks: Record<string, StepMark> } = $props();

  let canvas = $state<HTMLDivElement | null>(null);
  let diagram = $state<Diagram | null>(null);
  let message = $state("");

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
        const { drawDiagram } = await import("#lib/bpmn/viewer");
        drawn = await drawDiagram(el, source);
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
    diagram?.mark(marks);
  });
</script>

<div
  bind:this={canvas}
  role="img"
  aria-label={t("definitions.diagramHeading")}
  class="bpmn-canvas h-[28rem] w-full overflow-hidden rounded-md border border-border bg-paper"
></div>
{#if message}
  <p role="alert" class="mt-3 text-sm text-danger">{message}</p>
{:else if !diagram}
  <p class="mt-3 text-sm text-muted">{t("definitions.loadingDiagram")}</p>
{/if}
{#if diagram}
  <p class="mt-3 text-sm text-muted">{t("run.overview.legend")}</p>
{/if}
