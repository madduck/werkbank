/** A process with one step, as the start of a new definition. */
export function newProcess(id: string = crypto.randomUUID()): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:pw="https://prozesswerk.example/ns" targetNamespace="https://prozesswerk.example/definitions">
  <process id="process_${id.replaceAll("-", "")}" name="New process" isExecutable="true">
    <startEvent id="start" />
    <sequenceFlow id="to_first_step" sourceRef="start" targetRef="first_step" />
    <userTask id="first_step" name="First step" />
    <sequenceFlow id="to_end" sourceRef="first_step" targetRef="end" />
    <endEvent id="end" />
  </process>
</definitions>
`;
}
