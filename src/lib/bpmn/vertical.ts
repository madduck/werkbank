import { withPositions } from "./layout";

interface Box {
  bounds: Element;
  /** The centre, before the change. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The space between a round or diamond shape and the text beside it. */
const LABEL_GAP = 6;
const LABEL = { width: 70, height: 14 };

const num = (element: Element, name: string) =>
  Number(element.getAttribute(name));
const named = (parent: Element | Document, name: string) =>
  [...parent.getElementsByTagName("*")].filter((e) => e.localName === name);
const children = (parent: Element, name: string) =>
  [...parent.children].filter((e) => e.localName === name);

function place(element: Element, x: number, y: number) {
  element.setAttribute("x", String(x));
  element.setAttribute("y", String(y));
}

/** A point on the edge of a box, on the matching side of the box once the axes are swapped. */
function swapOnEdge(box: Box, x: number, y: number): [number, number] {
  const dx = x - box.x;
  const dy = y - box.y;
  return Math.abs(dx) / box.width >= Math.abs(dy) / box.height
    ? [box.y + dy, box.x + (Math.sign(dx) * box.height) / 2]
    : [box.y + (Math.sign(dy) * box.width) / 2, box.x + dx];
}

/**
 * Returns the file with positions that run from top to bottom. bpmn-js draws what the file says, and
 * no tool lays out a process downwards, so this swaps the axes of a layout from left to right. The
 * shapes keep their size. A process that is already taller than wide stays as it is.
 */
export async function withVerticalPositions(xml: string): Promise<string> {
  const doc = new DOMParser().parseFromString(
    await withPositions(xml),
    "application/xml",
  );
  const boxes = new Map<string, Box>();
  const shapes = named(doc, "BPMNShape");
  for (const shape of shapes) {
    const [bounds] = children(shape, "Bounds");
    if (!bounds) continue;
    const width = num(bounds, "width");
    const height = num(bounds, "height");
    boxes.set(shape.getAttribute("bpmnElement") ?? "", {
      bounds,
      x: num(bounds, "x") + width / 2,
      y: num(bounds, "y") + height / 2,
      width,
      height,
    });
  }
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  const all = [...boxes.values()];
  if (span(all.map((box) => box.x)) <= span(all.map((box) => box.y)))
    return new XMLSerializer().serializeToString(doc);

  /** The new centre of each shape. A timer stays on the edge of its step. */
  const centres = new Map<string, [number, number]>();
  const hosts = new Map(
    named(doc, "boundaryEvent").map((e) => [
      e.id,
      e.getAttribute("attachedToRef") ?? "",
    ]),
  );
  for (const [id, box] of boxes) {
    const host = boxes.get(hosts.get(id) ?? "");
    centres.set(id, host ? swapOnEdge(host, box.x, box.y) : [box.y, box.x]);
  }

  const flows = new Map(named(doc, "sequenceFlow").map((e) => [e.id, e]));
  for (const edge of named(doc, "BPMNEdge")) {
    const flow = flows.get(edge.getAttribute("bpmnElement") ?? "");
    const points = children(edge, "waypoint");
    points.forEach((point, i) => {
      const [x, y] = [num(point, "x"), num(point, "y")];
      const end =
        i === 0
          ? flow?.getAttribute("sourceRef")
          : i === points.length - 1
            ? flow?.getAttribute("targetRef")
            : null;
      const box = boxes.get(end ?? "");
      const centre = centres.get(end ?? "");
      if (!box || !centre) return place(point, y, x);
      const [nx, ny] = swapOnEdge(box, x, y);
      place(point, nx + centre[0] - box.y, ny + centre[1] - box.x);
    });
    // Without a position, bpmn-js puts the text at the middle of the line.
    for (const label of children(edge, "BPMNLabel")) label.remove();
  }

  for (const shape of shapes) {
    const id = shape.getAttribute("bpmnElement") ?? "";
    const box = boxes.get(id);
    const centre = centres.get(id);
    if (!box || !centre) continue;
    const [x, y] = centre;
    place(box.bounds, x - box.width / 2, y - box.height / 2);
    // Only events and gateways have a text beside them. Below them is the way to the next step.
    const [label] = children(shape, "BPMNLabel");
    label?.remove();
    if (box.width > 50) continue;
    const text = doc.createElementNS(shape.namespaceURI, "BPMNLabel");
    const bounds = box.bounds.cloneNode() as Element;
    place(
      bounds,
      x + box.width / 2 + LABEL_GAP,
      y - box.height / 2 - LABEL.height / 2,
    );
    bounds.setAttribute("width", String(LABEL.width));
    bounds.setAttribute("height", String(LABEL.height));
    text.append(bounds);
    shape.append(text);
  }
  return new XMLSerializer().serializeToString(doc);
}
