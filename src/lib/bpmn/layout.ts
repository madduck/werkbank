/**
 * Whether a BPMN file already has diagram positions. A file without them gets a generated layout
 * before it is drawn. A file with them keeps the designer's positions.
 */
export function hasDiagram(xml: string): boolean {
  return /<(?:[\w.-]+:)?BPMNDiagram[\s>]/.test(xml);
}
