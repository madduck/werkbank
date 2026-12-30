import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css";
import NavigatedViewer from "bpmn-js/lib/NavigatedViewer";
import { withPositions } from "./layout";
import type { StepMark } from "./overview";

/** Room around the process, so that thick outlines are not cut off. */
const MARGIN = 10;
/** The bpmn.io logo sits in the bottom corner. Its licence wants it visible and not overlapped. */
const LOGO_HEIGHT = 44;

/**
 * A drawn process. `mark` highlights steps by element ID, and replaces the earlier marks. `fit` gives
 * the container the size of the process, scaled down if it is wider than `width`.
 */
export interface Diagram {
  fit(width: number): void;
  mark(marks: Record<string, StepMark>): void;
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

/**
 * Draws a deployed process read-only. `modeler.ts` opens one for editing. The page loads this module
 * on demand, so the admin list stays light. A file without diagram positions gets a generated layout,
 * and the stored file is not changed.
 */
export async function drawDiagram(
  container: HTMLElement,
  xml: string,
): Promise<Diagram> {
  const viewer = new NavigatedViewer({ container });
  try {
    await viewer.importXML(await withPositions(xml));
  } catch (e) {
    viewer.destroy();
    throw e;
  }
  const canvas = viewer.get<Canvas>("canvas", true);
  const registry = viewer.get<{ get(id: string): unknown }>(
    "elementRegistry",
    true,
  );
  canvas.zoom("fit-viewport");
  const { inner } = canvas.viewbox();
  let applied: Record<string, StepMark> = {};
  return {
    fit(room) {
      const width = inner.width + 2 * MARGIN;
      const height = inner.height + 2 * MARGIN;
      const scale = Math.min(1, room / width);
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
      for (const [id, mark] of Object.entries(applied))
        canvas.removeMarker(id, `pw-${mark}`);
      // addMarker throws for an ID that the diagram does not contain, so skip those.
      for (const [id, mark] of Object.entries(marks))
        if (registry.get(id)) canvas.addMarker(id, `pw-${mark}`);
      applied = marks;
    },
    destroy: () => viewer.destroy(),
  };
}
