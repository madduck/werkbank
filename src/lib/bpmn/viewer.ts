import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css";
import NavigatedViewer from "bpmn-js/lib/NavigatedViewer";
import { withPositions } from "./layout";

/**
 * Draws a deployed process read-only. `modeler.ts` opens one for editing. The page loads this module
 * on demand, so the admin list stays light. A file without diagram positions gets a generated layout,
 * and the stored file is not changed. The returned function destroys the viewer.
 */
export async function drawDiagram(
  container: HTMLElement,
  xml: string,
): Promise<() => void> {
  const viewer = new NavigatedViewer({ container });
  try {
    await viewer.importXML(await withPositions(xml));
  } catch (e) {
    viewer.destroy();
    throw e;
  }
  viewer.get<{ zoom(mode: string): void }>("canvas", true).zoom("fit-viewport");
  return () => viewer.destroy();
}
