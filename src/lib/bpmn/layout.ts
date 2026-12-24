import { layoutProcess } from "bpmn-auto-layout";

const BPMN = "http://www.omg.org/spec/BPMN/20100524/MODEL";

/**
 * Whether a BPMN file already has diagram positions. A file without them gets a generated layout
 * before it is drawn. A file with them keeps the designer's positions.
 */
export function hasDiagram(xml: string): boolean {
  return /<(?:[\w.-]+:)?BPMNDiagram[\s>]/.test(xml);
}

/**
 * Adds the `incoming` and `outgoing` references that BPMN allows a file to leave out. The layout
 * reads only these, so without them it draws no connections.
 */
function withFlowReferences(xml: string): string {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  // The caller's import reports broken XML better than this could.
  if (doc.querySelector("parsererror")) return xml;
  const steps = new Map(
    [...doc.querySelectorAll("[id]")].map((step) => [step.id, step]),
  );
  for (const flow of doc.getElementsByTagNameNS(BPMN, "sequenceFlow")) {
    for (const [end, name] of [
      ["sourceRef", "outgoing"],
      ["targetRef", "incoming"],
    ]) {
      const step = steps.get(flow.getAttribute(end) ?? "");
      const known = [...(step?.children ?? [])].some(
        (c) => c.localName === name && c.textContent?.trim() === flow.id,
      );
      if (!step || known) continue;
      const tag = step.prefix ? `${step.prefix}:${name}` : name;
      const reference = doc.createElementNS(BPMN, tag);
      reference.textContent = flow.id;
      step.append(reference);
    }
  }
  return new XMLSerializer().serializeToString(doc);
}

/** Returns the file with positions, generating them if it has none. */
export async function withPositions(xml: string): Promise<string> {
  return hasDiagram(xml) ? xml : layoutProcess(withFlowReferences(xml));
}
