import { t } from "#lib/i18n/i18n.svelte";

/** A process with one step, as the start of a new definition. Its zone is the browser's. */
export function newProcess(id: string = crypto.randomUUID()): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:pw="https://prozesswerk.example/ns" targetNamespace="https://prozesswerk.example/definitions">
  <process id="process_${id.replaceAll("-", "")}" name="${t("designer.newProcess")}" pw:timeZone="${zone}" isExecutable="true">
    <startEvent id="start" />
    <sequenceFlow id="to_first_step" sourceRef="start" targetRef="first_step" />
    <userTask id="first_step" name="${t("designer.firstStep")}" />
    <sequenceFlow id="to_end" sourceRef="first_step" targetRef="end" />
    <endEvent id="end" />
  </process>
</definitions>
`;
}
