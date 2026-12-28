import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-js.css";
import "bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css";
import Modeler from "bpmn-js/lib/Modeler";
import type { Connection, Element, Shape } from "bpmn-js/lib/model/Types";
import type Modeling from "bpmn-js/lib/features/modeling/Modeling";
import type AutoPlace from "diagram-js/lib/features/auto-place/AutoPlace";
import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type { ContextPadEntries } from "diagram-js/lib/features/context-pad/ContextPadProvider";
import type Create from "diagram-js/lib/features/create/Create";
import type Palette from "diagram-js/lib/features/palette/Palette";
import type { PaletteEntries } from "diagram-js/lib/features/palette/PaletteProvider";
import type ElementFactory from "bpmn-js/lib/features/modeling/ElementFactory";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { MessageKey } from "#lib/i18n/en";
import { t } from "#lib/i18n/i18n.svelte";
import {
  PROZESSWERK,
  type ExtensionType,
  type Participant,
  type Values,
} from "./extensions";
import type { Due, Escalation } from "./due";
import { withPositions } from "./layout";

/** The elements the engine accepts, and that bpmn-js does not offer directly. */
const STEPS = [
  {
    id: "user-task",
    type: "bpmn:UserTask",
    group: "activity",
    icon: "bpmn-icon-user-task",
    create: "designer.tool.createTask",
    append: "designer.tool.appendTask",
  },
  {
    id: "parallel-gateway",
    type: "bpmn:ParallelGateway",
    group: "gateway",
    icon: "bpmn-icon-gateway-parallel",
    create: "designer.tool.createGateway",
    append: "designer.tool.appendGateway",
  },
  {
    id: "exclusive-gateway",
    type: "bpmn:ExclusiveGateway",
    group: "gateway",
    icon: "bpmn-icon-gateway-xor",
    create: "designer.tool.createChoice",
    append: "designer.tool.appendChoice",
  },
] as const;

/** The texts of bpmn-js that this editor can show, by their English original. */
const BPMN_JS: Record<string, MessageKey> = {
  "Activate hand tool": "designer.tool.hand",
  "Activate lasso tool": "designer.tool.lasso",
  "Activate create/remove space tool": "designer.tool.space",
  "Activate global connect tool": "designer.tool.connect",
  "Create start event": "designer.tool.createStart",
  "Create end event": "designer.tool.createEnd",
  "Append end event": "designer.tool.appendEnd",
  "Connect to other element": "designer.tool.connectTo",
  Delete: "designer.tool.delete",
  "Search in diagram": "designer.tool.search",
  "Align elements": "designer.tool.align",
  "Align elements left": "designer.tool.alignLeft",
  "Align elements center": "designer.tool.alignCenter",
  "Align elements right": "designer.tool.alignRight",
  "Align elements top": "designer.tool.alignTop",
  "Align elements middle": "designer.tool.alignMiddle",
  "Align elements bottom": "designer.tool.alignBottom",
  "Distribute elements horizontally": "designer.tool.spreadAcross",
  "Distribute elements vertically": "designer.tool.spreadDown",
};

/** Translates the texts of bpmn-js. One that is not listed stays English. */
function translate(text: string, values: Record<string, string> = {}): string {
  const key = BPMN_JS[text];
  return key
    ? t(key)
    : text.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
}

const PALETTE = [
  "hand-tool",
  "lasso-tool",
  "space-tool",
  "global-connect-tool",
  "tool-separator",
  "create.start-event",
  "create.end-event",
];
/** The palette and its margin, in pixels. */
const PALETTE_WIDTH = 80;
const CONTEXT_PAD = ["append.end-event", "connect", "delete"];
/** How far the later steps move to make room for a new gateway, in pixels. */
const GATEWAY_ROOM = 110;
/** Between a path and its name, in pixels. */
const LABEL_GAP = 6;
/** Where a new timer sits on its step, in pixels from the right corner. */
const TIMER_INSET = 25;

function keep<T>(entries: Record<string, T>, ids: string[]): Record<string, T> {
  return Object.fromEntries(
    Object.entries(entries).filter(([id]) => ids.includes(id)),
  );
}

/** Offers only the elements the engine accepts. Runs after the bpmn-js providers. */
class SupportedElements {
  static $inject = [
    "palette",
    "contextPad",
    "create",
    "elementFactory",
    "autoPlace",
  ];

  constructor(
    palette: Palette,
    contextPad: ContextPad,
    create: Create,
    elementFactory: ElementFactory,
    autoPlace: AutoPlace,
  ) {
    const LATE = 500;
    palette.registerProvider(LATE, {
      getPaletteEntries: () => (entries: PaletteEntries) => {
        const kept = keep(entries, PALETTE);
        for (const { id, type, group, icon, create: title } of STEPS) {
          const start = (event: Event) =>
            create.start(event, elementFactory.createShape({ type }));
          kept[`create.${id}`] = {
            group,
            className: icon,
            title: t(title),
            action: { dragstart: start, click: start },
          };
        }
        return kept;
      },
    });
    contextPad.registerProvider(LATE, {
      getContextPadEntries: (element) => {
        return (entries: ContextPadEntries) => {
          // Something can follow a timer only if it ends its step.
          if ((element as Element).type === "bpmn:BoundaryEvent")
            return keep(
              entries,
              (element as Element).businessObject.cancelActivity
                ? ["connect", "delete"]
                : ["delete"],
            );
          const kept = keep(entries, CONTEXT_PAD);
          // bpmn-js offers this for every element that may have a next step.
          if (!("append.end-event" in entries)) return kept;
          for (const { id, type, icon, append: title } of STEPS) {
            kept[`append.${id}`] = {
              group: "model",
              className: icon,
              title: t(title),
              action: {
                click: () =>
                  autoPlace.append(
                    element as Shape,
                    elementFactory.createShape({ type }),
                    {},
                  ),
                dragstart: (event: Event) =>
                  create.start(event, elementFactory.createShape({ type }), {
                    source: element,
                  }),
              },
            };
          }
          return kept;
        };
      },
    });
  }
}

export interface EditorEvents {
  /** The definition changed, through any edit, undo or redo. */
  onChange: () => void;
  /** One step is selected, or none. */
  onSelect: (elementId: string | null) => void;
}

/** A step, or the process itself. */
export interface Item {
  id: string;
  /** The BPMN type, such as `bpmn:UserTask`. */
  type: string;
  name: string;
  timeZone?: string;
  /** When a user task is due, or null. */
  due: Due | null;
  /** What happens when that time passes. */
  escalation: Escalation;
  /**
   * The outcome that a connection is for, or empty. Null for anything that cannot have one, because
   * no choice of path is before it.
   */
  outcome: string | null;
  /** The extensions of one type, in file order. */
  extensions: (type: ExtensionType) => Values[];
  /** The participants, in file order, with the members of a people list. */
  participants: () => Participant[];
}

interface Moddle {
  $type: string;
  get(name: string): unknown;
}
interface ModdleFactory {
  create(type: string, values: object): Moddle;
}

const extensionValues = (owner: Moddle): Moddle[] =>
  ((owner.get("extensionElements") as Moddle | undefined)?.get("values") as
    Moddle[] | undefined) ?? [];

const participantsOf = (owner: Moddle): Moddle[] =>
  extensionValues(owner)
    .filter((v) => v.$type === "pw:Participants")
    .flatMap((v) => v.get("items") as Moddle[]);

/** Reads the attributes and text that the descriptor declares for an extension, not its child lists. */
function plain(type: string, value: Moddle): Values {
  const declared = PROZESSWERK.types.find((t) => t.name === type);
  const entries = (declared?.properties as { name: string; isMany?: boolean }[])
    .filter(({ isMany }) => !isMany)
    .map(({ name }) => [name, value.get(name)] as const);
  return Object.fromEntries(
    entries.filter((entry): entry is [string, string] => entry[1] != null),
  );
}

/** The command that renames a participant. Its changes run before it is recorded, so one undo reverts them all. */
const RENAME = "pw:renameParticipant";

/** The command that lets a vote end without approval. One undo reverts all of it. */
const ALLOW = "pw:allowUnapproved";

/** The command that sets what happens when a step is overdue. One undo reverts all of it. */
const ESCALATE = "pw:escalate";

/** The command that sets when a step is due. One undo reverts all of it. */
const DUE = "pw:due";

/** A rename: the participants after it, and the start rule if it names the participant. */
interface Rename {
  from: string;
  to: string;
  items: Participant[];
  startRule?: Values;
}

interface CommandStack {
  execute: (command: string, context: object) => void;
  register: <T>(
    command: string,
    handler: { preExecute: (context: T) => void },
  ) => void;
}

/** The form with each people field that names `from` changed to `to`, or undefined when none does. */
function renameInForm(
  values: Values,
  from: string,
  to: string,
): Values | undefined {
  let form: {
    properties?: Record<string, Record<string, unknown> | null>;
  } | null;
  try {
    form = JSON.parse(values.text ?? "");
  } catch {
    return undefined;
  }
  const fields = Object.values(form?.properties ?? {}).filter(
    (f): f is Record<string, unknown> => f?.["x-pw-people"] === from,
  );
  if (fields.length === 0) return undefined;
  for (const field of fields) field["x-pw-people"] = to;
  return { ...values, text: JSON.stringify(form, null, 2) };
}

/** One open definition. `load` replaces it. */
export interface Editor {
  /** Opens a definition. Returns warnings about content that could not be read. */
  load: (xml: string) => Promise<string[]>;
  xml: () => Promise<string>;
  /** Marks the faulty step on the canvas, or none. */
  mark: (elementId: string | null) => void;
  /** Selects a step and brings it into view. */
  reveal: (elementId: string) => void;
  /** Reads a step, or the process if `elementId` is null. */
  read: (elementId: string | null) => Item | null;
  /** Reads the start event and every user task, which are the elements that can have a form. */
  steps: () => Item[];
  setTimeZone: (zone: string) => void;
  /**
   * Sets when a step is due, or removes that. A new due date of a vote also closes it. Undo restores
   * it in one step.
   */
  setDue: (elementId: string, due: Due | null) => void;
  /**
   * Sets what happens when a step with a due date is overdue. If work then ends and no arrow leaves
   * the clock yet, this draws one to a new end. A vote gets a path for each result instead, because
   * its due date only closes it (engine ADR-0132). Undo restores it in one step.
   */
  setEscalation: (elementId: string, escalation: Escalation) => void;
  /**
   * Sets an option with which a vote can end without approval. If no choice of path follows it yet,
   * this draws one: the present path for an approval, and an end for the rest.
   */
  allow: (
    elementId: string,
    type: "Veto" | "Note" | "Close",
    values: Values,
  ) => void;
  /** Sets the outcome that a connection is for, or none if empty. */
  setOutcome: (elementId: string, outcome: string) => void;
  rename: (elementId: string | null, name: string) => void;
  /** Replaces all extensions of one type. Undo restores them in one step. */
  setExtensions: (
    elementId: string | null,
    type: ExtensionType,
    items: Values[],
  ) => void;
  /**
   * Replaces the participants, each with its members, and the start rule if one is given. Undo
   * restores them in one step.
   */
  setParticipants: (
    elementId: string | null,
    items: Participant[],
    startRule?: Values,
  ) => void;
  /**
   * Replaces the participants and renames every reference to the participant `from`, which is now
   * `to`: actors, handovers, the start rule, deliverable recipients and form fields. Undo restores all of them
   * in one step.
   */
  renameParticipant: (
    from: string,
    to: string,
    items: Participant[],
    startRule?: Values,
  ) => void;
  undo: () => void;
  redo: () => void;
  /** Shows the texts of the canvas in the current language. */
  relabel: () => void;
  destroy: () => void;
}

/** Opens a bpmn-js modeler. Pages load this module on demand, because it is large. */
export function createEditor(
  container: HTMLElement,
  events: EditorEvents,
): Editor {
  const modeler = new Modeler({
    container,
    // A copy, because bpmn-moddle adds the prefix to every property name in place.
    moddleExtensions: { pw: structuredClone(PROZESSWERK) },
    additionalModules: [
      {
        __init__: ["supportedElements"],
        supportedElements: ["type", SupportedElements],
        translate: ["value", translate],
      },
    ],
  });
  const canvas = modeler.get<Canvas>("canvas");
  const registry = modeler.get<ElementRegistry>("elementRegistry");
  let marked: string | null = null;

  modeler.on("commandStack.changed", (event: { trigger?: string }) => {
    // Loading a file clears the history. That is not an edit.
    if (event.trigger !== "clear") events.onChange();
  });

  /**
   * A label has its own ID, `<step>_label`. It and a timer stand for their step. The process is null.
   */
  function stepOf(elementId: string): string | null {
    if (elementId === canvas.getRootElement().id) return null;
    const id = elementId.replace(/_label$/, "");
    return (registry.get(id) as Shape | undefined)?.host?.id ?? id;
  }

  modeler.on(
    "selection.changed",
    ({ newSelection }: { newSelection: { id: string }[] }) =>
      events.onSelect(
        newSelection.length === 1 ? stepOf(newSelection[0].id) : null,
      ),
  );

  const modeling = modeler.get<Modeling>("modeling");
  const moddle = modeler.get<ModdleFactory>("moddle");
  const find = (elementId: string | null) =>
    (elementId === null ? canvas.getRootElement() : registry.get(elementId)) as
      Element | undefined;

  /** Replaces the extensions of some containers in one edit, and keeps every other extension. */
  function replace(
    elementId: string | null,
    containers: Record<string, Moddle[]>,
  ) {
    const element = find(elementId);
    if (!element) return;
    const kept = extensionValues(element.businessObject).filter(
      (v) => !(v.$type in containers),
    );
    const values = [...kept, ...Object.values(containers).flat()];
    modeling.updateProperties(element, {
      extensionElements: values.length
        ? moddle.create("bpmn:ExtensionElements", { values })
        : undefined,
    });
  }

  /** Replaces the participants, each with its members, and the start rule if one is given. */
  function setParticipants(
    elementId: string | null,
    items: Participant[],
    startRule?: Values,
  ) {
    const created = items.map(({ members, ...attributes }) =>
      moddle.create("pw:Participant", {
        ...Object.fromEntries(
          Object.entries(attributes).filter(([, v]) => v !== undefined),
        ),
        members: members.map((m) => moddle.create("pw:Member", m)),
      }),
    );
    replace(elementId, {
      "pw:Participants":
        created.length > 0
          ? [moddle.create("pw:Participants", { items: created })]
          : [],
      ...(startRule
        ? { "pw:StartRule": [moddle.create("pw:StartRule", startRule)] }
        : {}),
    });
  }

  /** The start event and the user tasks, which are the elements that can have a form. */
  const stepElements = () =>
    registry.filter((e) =>
      ["bpmn:StartEvent", "bpmn:UserTask"].includes((e as Element).type),
    ) as Element[];

  /** The extensions of one type that `rename` changes, in file order. Undefined when none changes. */
  function renamedValues(
    owner: Moddle,
    type: ExtensionType,
    rename: (v: Values) => Values | undefined,
  ): Moddle[] | undefined {
    const values = extensionValues(owner).filter(
      (v) => v.$type === `pw:${type}`,
    );
    const next = values.map((v) => {
      const changed = rename(plain(type, v));
      return changed ? moddle.create(`pw:${type}`, changed) : v;
    });
    return next.some((v, n) => v !== values[n]) ? next : undefined;
  }

  function renameAll({ from, to, items, startRule }: Rename) {
    setParticipants(null, items, startRule);
    const renames: [ExtensionType, (v: Values) => Values | undefined][] = [
      [
        "Actor",
        (v) =>
          v.source === "participant" && v.ref === from
            ? { ...v, ref: to }
            : undefined,
      ],
      [
        "Close",
        (v) =>
          v.source === "participant" && v.ref === from
            ? { ...v, ref: to }
            : undefined,
      ],
      [
        "Deliverable",
        (v) => (v.recipient === from ? { ...v, recipient: to } : undefined),
      ],
      ["Form", (v) => renameInForm(v, from, to)],
      ["StartForm", (v) => renameInForm(v, from, to)],
    ];
    for (const element of stepElements()) {
      const owner = element.businessObject as Moddle;
      const containers: Record<string, Moddle[]> = {};
      for (const [type, rename] of renames) {
        const values = renamedValues(owner, type, rename);
        if (values) containers[`pw:${type}`] = values;
      }
      if (Object.keys(containers).length > 0) replace(element.id, containers);
      const { assigns } = escalationOf(element);
      if (assigns.some((a) => a.ref === from))
        setAssigns(
          timersOf(element)[0],
          assigns.map((a) => (a.ref === from ? { ...a, ref: to } : a)),
        );
    }
  }

  /** The timers on a step. The engine accepts one. */
  const timersOf = (step: Element) =>
    ((step as Shape).attachers ?? []).filter(
      (e) => (e as Shape & Element).type === "bpmn:BoundaryEvent",
    ) as Shape[];

  const definitionOf = (timer: Shape) =>
    (timer.businessObject.get("eventDefinitions") as Moddle[] | undefined)?.[0];

  function dueOf(step: Element): Due | null {
    for (const timer of timersOf(step)) {
      const text = (name: string) =>
        (
          (definitionOf(timer)?.get(name) as Moddle | undefined)?.get(
            "body",
          ) as string | undefined
        )?.trim();
      const after = text("timeDuration");
      if (after !== undefined) return { kind: "after", text: after };
      const at = text("timeDate");
      if (at !== undefined) return { kind: "at", text: at };
    }
    return null;
  }

  const isVote = (step: Element) =>
    extensionValues(step.businessObject).some((v) => v.$type === "pw:Quorum");

  function changeDue({
    elementId,
    due,
  }: {
    elementId: string;
    due: Due | null;
  }) {
    const step = find(elementId) as Shape | undefined;
    if (!step) return;
    const [timer] = timersOf(step);
    const definition = timer && definitionOf(timer);
    if (!due) {
      if (timer)
        commands.execute(ESCALATE, {
          elementId,
          escalation: { assigns: [], ends: false },
          remove: true,
        });
      return;
    }
    const time = moddle.create("bpmn:FormalExpression", { body: due.text });
    const times = {
      timeDuration: due.kind === "after" ? time : undefined,
      timeDate: due.kind === "at" ? time : undefined,
    };
    if (definition) {
      modeling.updateModdleProperties(timer, definition as never, times);
      return;
    }
    const created = modeler.get<ElementFactory>("elementFactory").createShape({
      type: "bpmn:BoundaryEvent",
      eventDefinitionType: "bpmn:TimerEventDefinition",
      cancelActivity: false,
    });
    Object.assign(definitionOf(created)!, times);
    modeling.createShape(
      created,
      { x: step.x + step.width - TIMER_INSET, y: step.y + step.height },
      step,
      { attach: true },
    );
    if (isVote(step as unknown as Element))
      escalate({ elementId, escalation: { assigns: [], ends: true } });
  }

  function escalationOf(step: Element): Escalation {
    const [timer] = timersOf(step);
    const owner = timer?.businessObject as Moddle | undefined;
    return {
      assigns: owner
        ? extensionValues(owner)
            .filter((v) => v.$type === "pw:Escalation")
            .flatMap((v) => v.get("items") as Moddle[])
            .map((v) => plain("Assign", v))
        : [],
      ends: owner?.get("cancelActivity") === true,
    };
  }

  function setAssigns(timer: Shape, assigns: Values[]) {
    const items = assigns.map((a) => moddle.create("pw:Assign", a));
    replace(timer.id, {
      "pw:Escalation": items.length
        ? [moddle.create("pw:Escalation", { items })]
        : [],
    });
  }

  /** Draws an end below the clock, where nothing else is, with an arrow to it. */
  function drawLatePath(timer: Shape) {
    const x = timer.x + timer.width / 2;
    let y = timer.y + timer.height / 2 + 90;
    const near = 45;
    const taken = () =>
      registry.filter(
        (e) =>
          "x" in e &&
          (e as Shape).parent === timer.parent &&
          (e as Shape).x < x + near &&
          (e as Shape).x + (e as Shape).width > x - near &&
          (e as Shape).y < y + near &&
          (e as Shape).y + (e as Shape).height > y - near,
      ).length > 0;
    while (taken()) y += near;
    const end = modeling.appendShape(
      timer,
      modeler
        .get<ElementFactory>("elementFactory")
        .createShape({ type: "bpmn:EndEvent" }),
      { x, y },
      timer.parent as Shape,
    );
    modeling.updateProperties(end as Element, {
      name: t("designer.escalate.late"),
    });
  }

  function escalate({
    elementId,
    escalation: { assigns, ends },
    remove,
  }: {
    elementId: string;
    escalation: Escalation;
    remove?: boolean;
  }) {
    const [timer] = timersOf(find(elementId)!);
    if (!timer) return;
    setAssigns(timer, assigns);
    modeling.updateProperties(timer as unknown as Element, {
      cancelActivity: ends,
    });
    const paths = [...timer.outgoing] as Connection[];
    const vote = isVote(find(elementId)!);
    if (ends && vote) drawChoice(find(elementId) as Shape);
    if (ends && !vote && paths.length === 0) drawLatePath(timer);
    if (!ends || vote) {
      const targets = paths.map((path) => path.target as Shape & Element);
      modeling.removeElements(paths);
      // An end that nothing leads to any more goes with its arrow.
      modeling.removeElements(
        targets.filter(
          (s) => s.type === "bpmn:EndEvent" && s.incoming.length === 0,
        ),
      );
    }
    if (remove) modeling.removeElements(timersOf(find(elementId)!));
  }

  const commands = modeler.get<CommandStack>("commandStack");
  commands.register(ESCALATE, { preExecute: escalate });
  commands.register(DUE, { preExecute: changeDue });
  commands.register<Rename>(RENAME, { preExecute: renameAll });

  function setOutcome(flow: Element, outcome: string) {
    const names: Record<string, string> = {
      ok: t("designer.outcome.ok"),
      veto: t("designer.outcome.veto"),
      expired: t("designer.outcome.expired"),
    };
    const name = flow.businessObject.get("name") as string | undefined;
    // A name that the designer wrote stays.
    const own = name && !Object.values(names).includes(name);
    modeling.updateProperties(flow, {
      "pw:outcome": outcome || undefined,
      ...(own ? {} : { name: names[outcome] }),
    });
  }

  function drawPaths({
    elementId,
    type,
    values,
  }: {
    elementId: string;
    type: string;
    values: Values;
  }) {
    replace(elementId, {
      [`pw:${type}`]: [moddle.create(`pw:${type}`, values)],
    });
    drawChoice(find(elementId) as Shape);
  }

  /** Draws a path for approval and one for the rest after a vote, unless a choice follows it. */
  function drawChoice(step: Shape) {
    const [flow] = step.outgoing as Connection[];
    if (!flow || (flow.target as Element).type === "bpmn:ExclusiveGateway")
      return;
    const right = step.x + step.width;
    const later = registry.filter(
      (e) => "x" in e && !(e as Shape).host && (e as Shape).x >= right,
    ) as Shape[];
    modeling.moveElements(later, { x: GATEWAY_ROOM, y: 0 });
    const factory = modeler.get<ElementFactory>("elementFactory");
    const middle = step.y + step.height / 2;
    const gateway = modeling.createShape(
      factory.createShape({ type: "bpmn:ExclusiveGateway" }),
      { x: right + GATEWAY_ROOM / 2 + 20, y: middle },
      step.parent as Shape,
    );
    modeling.reconnectStart(flow, gateway, {
      x: gateway.x + gateway.width,
      y: middle,
    });
    modeling.connect(step, gateway);
    setOutcome(flow, "ok");
    const end = modeling.appendShape(
      gateway,
      factory.createShape({ type: "bpmn:EndEvent" }),
      { x: gateway.x + gateway.width / 2, y: step.y + step.height + 90 },
      step.parent as Shape,
    );
    modeling.updateProperties(end as Element, {
      name: t("designer.outcome.end"),
    });
    const rejected = end.incoming[0] as Connection;
    setOutcome(rejected, "veto");
    // The path goes straight down, through the middle of its own name.
    const [label] = rejected.labels as Shape[];
    if (label)
      modeling.moveShape(label, { x: label.width / 2 + LABEL_GAP, y: 0 });
  }

  commands.register(ALLOW, { preExecute: drawPaths });

  function item(element: Element): Item {
    const owner = element.businessObject as Moddle & { id: string };
    return {
      id: owner.id,
      type: owner.$type,
      timeZone: owner.get("pw:timeZone") as string | undefined,
      due: dueOf(element),
      escalation: escalationOf(element),
      outcome:
        (element as unknown as { source?: Element }).source?.type ===
        "bpmn:ExclusiveGateway"
          ? ((owner.get("pw:outcome") as string | undefined) ?? "")
          : null,
      name: (owner.get("name") as string | undefined) ?? "",
      extensions(type) {
        return extensionValues(owner)
          .filter((v) => v.$type === `pw:${type}`)
          .map((value) => plain(type, value));
      },
      participants: () =>
        participantsOf(owner).map((value) => ({
          ...plain("Participant", value),
          members: (value.get("members") as Moddle[]).map((m) =>
            plain("Member", m),
          ),
        })),
    };
  }

  return {
    read(elementId) {
      const element = find(elementId);
      return element ? item(element) : null;
    },
    steps: () => stepElements().map((e) => item(e)),
    setTimeZone(zone) {
      modeling.updateProperties(find(null)!, {
        "pw:timeZone": zone.trim() || undefined,
      });
    },
    setDue: (elementId, due) => commands.execute(DUE, { elementId, due }),
    setEscalation: (elementId, escalation) =>
      commands.execute(ESCALATE, { elementId, escalation }),
    allow: (elementId, type, values) =>
      commands.execute(ALLOW, { elementId, type, values }),
    setOutcome(elementId, outcome) {
      const flow = find(elementId);
      if (flow) setOutcome(flow, outcome);
    },
    rename(elementId, name) {
      const element = find(elementId);
      if (element)
        modeling.updateProperties(element, { name: name.trim() || undefined });
    },
    setExtensions(elementId, type, items) {
      replace(elementId, {
        [`pw:${type}`]: items.map((values) =>
          moddle.create(`pw:${type}`, values),
        ),
      });
    },
    setParticipants,
    renameParticipant(from, to, items, startRule) {
      commands.execute(RENAME, { from, to, items, startRule });
    },
    async load(xml) {
      marked = null;
      const { warnings } = await modeler.importXML(await withPositions(xml));
      // Centre the diagram, then shrink it so that the palette does not cover its first step.
      const { width, height } = canvas.getSize();
      const middle = { x: width / 2, y: height / 2 };
      const fitted = canvas.zoom("fit-viewport", middle);
      canvas.zoom(fitted * (1 - (2 * PALETTE_WIDTH) / width), middle);
      return warnings;
    },
    async xml() {
      const { xml, error } = await modeler.saveXML({ format: true });
      if (xml === undefined)
        throw error ?? new Error("saveXML returned no XML");
      return xml;
    },
    mark(elementId) {
      if (marked && registry.get(marked)) canvas.removeMarker(marked, "faulty");
      // A fault of the whole process would mark every step.
      const step = elementId && stepOf(elementId);
      marked = step && registry.get(step) ? step : null;
      if (marked) canvas.addMarker(marked, "faulty");
    },
    reveal(elementId) {
      const element = registry.get(elementId);
      if (!element) return;
      modeler.get<Selection>("selection").select(element);
      canvas.scrollToElement(elementId);
    },
    undo: () => modeler.get<{ undo(): void }>("commandStack").undo(),
    redo: () => modeler.get<{ redo(): void }>("commandStack").redo(),
    relabel: () =>
      modeler
        .get<{ fire(event: string): void }>("eventBus")
        .fire("i18n.changed"),
    destroy: () => modeler.destroy(),
  };
}
