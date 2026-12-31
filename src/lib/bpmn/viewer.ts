import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css";
import NavigatedViewer from "bpmn-js/lib/NavigatedViewer";
import { withPositions } from "./layout";
import type { Mark, ProcessGraph } from "./overview";

/** Room around the process, so that thick outlines are not cut off. */
const MARGIN = 10;
/** The bpmn.io logo sits in the bottom corner. Its licence wants it visible and not overlapped. */
const LOGO_HEIGHT = 44;
/** The smallest scale for the sake of the height. The text is 12 px at full size. */
const MIN_SCALE = 0.75;

/** The colours of the page, for a diagram without a white canvas. They follow the theme. */
export const PAGE_COLOURS = {
  defaultFillColor: "var(--surface)",
  defaultStrokeColor: "var(--fg)",
  defaultLabelColor: "var(--fg)",
};

/**
 * A drawn process. `mark` highlights its parts by element ID, and replaces the earlier marks. `fit` gives
 * the container the size of the process, scaled down to `width`, and to `height` as long as the text
 * stays readable.
 */
export interface Diagram {
  graph: ProcessGraph;
  fit(width: number, height: number): void;
  mark(marks: Record<string, Mark>): void;
  destroy(): void;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Canvas {
  zoom(mode: string): void;
  resized(): void;
  viewbox(): { inner: Box };
  viewbox(box: Box): void;
  addMarker(element: string, marker: string): void;
  removeMarker(element: string, marker: string): void;
}

interface Element {
  id: string;
  type: string;
  businessObject?: { name?: string };
  host?: Element;
  source?: Element;
  target?: Element;
  labelTarget?: Element;
}

const KINDS: Record<string, ProcessGraph["nodes"][number]["kind"]> = {
  "bpmn:StartEvent": "start",
  "bpmn:EndEvent": "end",
  "bpmn:ExclusiveGateway": "exclusive",
  "bpmn:ParallelGateway": "parallel",
  "bpmn:BoundaryEvent": "timer",
};

function toGraph(elements: Element[]): ProcessGraph {
  const graph: ProcessGraph = { nodes: [], flows: [] };
  for (const element of elements) {
    const { id, type, source, target, host, businessObject } = element;
    // The label of an event or gateway is an element of its own.
    if (element.labelTarget) continue;
    if (type === "bpmn:SequenceFlow" && source && target)
      graph.flows.push({ id, source: source.id, target: target.id });
    const kind = KINDS[type] ?? (type.endsWith("Task") ? "step" : null);
    if (kind)
      graph.nodes.push({
        id,
        kind,
        name: businessObject?.name,
        host: host?.id,
      });
  }
  return graph;
}

/**
 * Draws a deployed process read-only. `modeler.ts` opens one for editing. The page loads this module
 * on demand, so the admin list stays light. A file without diagram positions gets a generated layout,
 * and the stored file is not changed.
 */
export async function drawDiagram(
  container: HTMLElement,
  xml: string,
  colours?: typeof PAGE_COLOURS,
): Promise<Diagram> {
  const viewer = new NavigatedViewer({ container, bpmnRenderer: colours });
  try {
    await viewer.importXML(await withPositions(xml));
  } catch (e) {
    viewer.destroy();
    throw e;
  }
  const canvas = viewer.get<Canvas>("canvas", true);
  const registry = viewer.get<{
    get(id: string): unknown;
    getAll(): Element[];
  }>("elementRegistry", true);
  canvas.zoom("fit-viewport");
  const { inner } = canvas.viewbox();
  let applied: Record<string, Mark> = {};
  return {
    graph: toGraph(registry.getAll()),
    fit(room, tall) {
      const width = inner.width + 2 * MARGIN;
      const height = inner.height + 2 * MARGIN;
      const scale = Math.min(
        1,
        room / width,
        Math.max(MIN_SCALE, (tall - LOGO_HEIGHT) / height),
      );
      container.style.width = `${width * scale}px`;
      container.style.height = `${height * scale + LOGO_HEIGHT}px`;
      canvas.resized();
      canvas.viewbox({
        x: inner.x - MARGIN,
        y: inner.y - MARGIN,
        width,
        height: height + LOGO_HEIGHT / scale,
      });
    },
    mark(marks) {
      // Marking throws for an ID that the diagram does not contain, so skip those. bpmn-js gives the
      // separate label of an event or gateway this ID.
      const drawn = (id: string) =>
        [id, `${id}_label`].filter((part) => registry.get(part));
      for (const [id, mark] of Object.entries(applied))
        for (const part of drawn(id)) canvas.removeMarker(part, `pw-${mark}`);
      for (const [id, mark] of Object.entries(marks))
        for (const part of drawn(id)) canvas.addMarker(part, `pw-${mark}`);
      applied = marks;
    },
    destroy: () => viewer.destroy(),
  };
}
