// bpmn-auto-layout 1.3.0 ships no type declarations. This declares the one function the viewer uses,
// which resolves to the laid-out XML as a string.
declare module 'bpmn-auto-layout' {
  export function layoutProcess(xml: string): Promise<string>;
}
