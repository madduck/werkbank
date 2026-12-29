import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css";
import NavigatedViewer from "bpmn-js/lib/NavigatedViewer";
import { withPositions } from "./layout";
import type { StepMark } from "./overview";

/** A drawn process. `mark` highlights steps by element ID, and replaces the earlier marks. */
export interface Diagram {
  mark(marks: Record<string, StepMark>): void;
  destroy(): void;
}

interface Canvas {
  zoom(mode: string): void;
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
  let applied: Record<string, StepMark> = {};
  return {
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
