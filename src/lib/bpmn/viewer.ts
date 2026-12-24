import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css";
import NavigatedViewer from "bpmn-js/lib/NavigatedViewer";
import { layoutProcess } from "bpmn-auto-layout";
import { hasDiagram } from "./layout";

/**
 * Draws a deployed process read-only. This is the first step toward the designer (ADR-0033);
 * the modeler replaces it later. The page loads this module on demand, so the admin list stays
 * light. A file without diagram positions gets a generated layout, and the stored file is not
 * changed. The returned function destroys the viewer.
 */
export async function drawDiagram(
  container: HTMLElement,
  xml: string,
): Promise<() => void> {
  const viewer = new NavigatedViewer({ container });
  try {
    await viewer.importXML(hasDiagram(xml) ? xml : await layoutProcess(xml));
  } catch (e) {
    viewer.destroy();
    throw e;
  }
  viewer.get<{ zoom(mode: string): void }>("canvas", true).zoom("fit-viewport");
  return () => viewer.destroy();
}
