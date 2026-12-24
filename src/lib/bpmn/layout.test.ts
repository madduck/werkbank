import { describe, expect, it } from "vitest";
import { hasDiagram } from "./layout";

describe("hasDiagram", () => {
  it("finds diagram positions with a prefixed element", () => {
    expect(
      hasDiagram(
        '<bpmn:definitions><bpmndi:BPMNDiagram id="d"/></bpmn:definitions>',
      ),
    ).toBe(true);
  });

  it("finds diagram positions in a default namespace", () => {
    expect(
      hasDiagram(
        '<definitions><BPMNDiagram id="d"></BPMNDiagram></definitions>',
      ),
    ).toBe(true);
  });

  it("reports a process with no diagram", () => {
    expect(
      hasDiagram(
        '<definitions><process id="p"><startEvent id="s"/></process></definitions>',
      ),
    ).toBe(false);
  });
});
