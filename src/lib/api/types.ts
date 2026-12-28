// Wire types for the Prozesswerk API (see docs/api.md and src/prozesswerk/schemas.py
// in the engine repository). Keep them in step with the engine; they are not generated.

/** RFC 9457 problem details. `fields` maps a field name to a validator code. */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  fields?: Record<string, string>;
  /** Set when a definition is refused: the ID of the faulty step, or of the element around the fault. */
  element_id?: string | null;
  /** Set when a definition is refused: the file in the bundle. */
  path?: string | null;
  /** Set when a declared participant names an unknown person or group. */
  participant?: string;
}

export interface CurrentUser {
  id: string;
  display_name: string;
  email: string | null;
  groups: string[];
  is_admin: boolean;
  /** True when local login is enabled and the account has a password to change. */
  has_local_password: boolean;
  /** The language the user chose, as a tag such as `de-CH`. Not necessarily one Werkbank has. */
  locale: string | null;
}

/** What Werkbank stores for the user. The engine does not check the values, so check them here. */
export type StoredPreferences = Partial<
  Record<"theme" | "toastSeconds", unknown>
>;

/** An earlier step's field that a waiting task may read. */
export interface InputRef {
  step: string;
  field: string;
}

export interface TaskView {
  id: string;
  run_id: string;
  activation_id: string;
  step_id: string;
  step_name: string | null;
  action_label: string | null;
  done_label: string | null;
  status: string;
  head_seq: number;
  /** When the task is due, as RFC 3339 with a zone. Null when it has no deadline. */
  deadline_at: string | null;
  next_escalation: NextEscalation;
  /** The reader got the step because others did not finish it in time. */
  handed_over: boolean;
  /** JSON Schema 2020-12 object, or null for a task without input. */
  form: Record<string, unknown> | null;
  /** The IANA zone of every time in the form, or null (engine ADR-0130). */
  time_zone: string | null;
  inputs: InputRef[];
  /** Set if someone sent the run back to this step (ADR-0124). */
  returned: Returned | null;
  /** The reader's own earlier answers for a step that opened again. Only when reading one task. */
  previous: Record<string, unknown> | null;
  /** Set if the step opened because an earlier one was not approved (ADR-0129). */
  unapproved: Unapproved | null;
  /** The actor may block the step, or abstain, instead of submitting it. */
  can_abstain: boolean;
  can_block: boolean;
  /**
   * People the actor may name, keyed by form field: the pool of a `x-pw-people` array and the
   * list of a `x-pw-person` string. Only the assigned actor and administrators get them (ADR-0092).
   */
  candidates: Record<string, Person[]>;
}

export interface TaskPage {
  items: TaskView[];
  /** Pass back unchanged for the next page. Null on the last page. */
  next_cursor: string | null;
}

/** A user shown by name only, as the engine shows participants. */
export interface Person {
  id: string;
  display_name: string;
}

/**
 * An earlier step that was not approved. `veto`: someone blocked it. `expired`: it got too few
 * approvals. Only the people who now act on it get this. An abstention may have no reason.
 */
export interface Unapproved {
  step_id: string;
  step_name: string | null;
  outcome: "veto" | "expired";
  answers: { by: Person; choice: Vote; reason: string | null }[];
}

/** How a vote stands. */
export interface Tally {
  needed: number;
  approvals: number;
  blocks: number;
  abstentions: number;
  waiting: number;
}

/** An open vote that the reader may close (ADR-0129). */
export interface OpenVote {
  activation_id: string;
  run_id: string;
  head_seq: number;
  step_id: string;
  step_name: string | null;
  activated_at: string;
  deadline_at: string | null;
  /** `end`: it closes by itself then (ADR-0132). */
  next_escalation: NextEscalation;
  tally: Tally;
}

export type Vote = "count" | "note" | "veto";

/** An open step and the people it still waits on. */
export interface ActiveStep {
  id: string;
  name: string | null;
  /** When the step is due, or null. */
  deadline_at: string | null;
  waiting_on: Person[];
}

/** What happens at the due date: others get the step, it ends, or nothing (ADR-0131). */
export type NextEscalation = "assign" | "end" | null;

/** Why a step was not approved: a block, too few approvals, or no time left. */
export type Shortfall = "veto" | "expired" | "deadline";

/**
 * One opening of a step (ADR-0123). `stopped`: the run was cancelled while the step was open.
 * `reverted`: a revert set this opening aside (ADR-0124). `handed_over`: others got the step at its
 * due date (ADR-0131).
 */
export interface ActivationView {
  id: string;
  step_id: string;
  step_name: string | null;
  status: "open" | "done" | "stopped" | "reverted" | "handed_over";
  activated_at: string;
  closed_at: string | null;
  deadline_at: string | null;
  waiting_on: Person[];
  /**
   * `proxy`: an administrator recorded it for this person (ADR-0083). `choice` and the `reason` for a
   * block are null unless the reader may know how that person voted (ADR-0127).
   */
  done_by: (Person & {
    proxy: boolean;
    choice: Vote | null;
    reason: string | null;
  })[];
  /** Set for a vote, if the reader may know how people voted. */
  tally: Tally | null;
  /** The reader may close this vote now. */
  can_close: boolean;
  next_escalation: NextEscalation;
  /** The step ended because its time ran out. */
  out_of_time: boolean;
  /** Set if the reader may send the run back to this step: the IDs of the steps undone with it. */
  undoes: string[] | null;
}

/** Who sent a run back. The reason is null for people it does not concern. */
export interface Returned {
  by: Person;
  at: string;
  reason: string | null;
}

/**
 * One time that a run was sent back, by a person or because a step was blocked. `discards`: steps
 * whose newer work an undo sets aside.
 */
export interface RevertView extends Omit<Returned, "by"> {
  by: Person | null;
  blocked_step_id: string | null;
  blocked_step_name: string | null;
  blocked_outcome: Shortfall | null;
  step_id: string;
  step_name: string | null;
  undone_by: Person | null;
  can_undo: boolean;
  discards: string[];
}

/** Every step of a run that has opened, oldest first, and those that have not. */
export interface RunProgress {
  items: ActivationView[];
  /** `certain` is false if a step depends on how an earlier one ends. */
  upcoming: { id: string; name: string | null; certain: boolean }[];
  reverts: RevertView[];
  head_seq: number;
}

/** Stored run states. `archived` is a cancelled run that is hidden from the default list (ADR-0087). */
export type RunStatus = "running" | "completed" | "cancelled" | "archived";

export interface RunView {
  id: string;
  definition_id: string;
  starter_id: string;
  /** The name the starter gave the run, or null (ADR-0102). */
  name: string | null;
  status: RunStatus;
  head_seq: number;
  started_at: string;
  completed_at: string | null;
  active_steps: ActiveStep[];
  /** The names of the end points that a completed run reached (ADR-0127). */
  results: string[];
}

/** Body of `POST /runs/{id}/cancel`. Administrators only (ADR-0087). */
export interface CancelRun {
  reason: string;
}

export interface RunPage {
  items: RunView[];
  next_cursor: string | null;
}

/** A run changed. Read it again when `head_seq` is newer than yours (ADR-0072). */
export interface RunNotice {
  run_id: string;
  head_seq: number;
}

export interface Submission {
  head_seq: number;
  data: Record<string, unknown>;
  /** Left out for ordinary work. A block (`veto`) needs a `reason`, an abstention (`note`)
   * may have one, and neither sends data (ADR-0129). */
  choice?: Vote;
  /** For a block or an abstention, or from an administrator for a step that allows a proxy (ADR-0083). */
  reason?: string;
}

/** An open task in a run, with the person it is assigned to. Oversight only. */
export interface RunTaskView extends TaskView {
  actor: Person;
}

export interface RunTaskList {
  items: RunTaskView[];
  /** Pass back unchanged for the next page. Null on the last page. */
  next_cursor: string | null;
}

/** Who may start a run from a version. */
export type StartKind = "any_authenticated" | "group" | "people" | "person";

export interface DefinitionView {
  id: string;
  name: string;
  version: number;
  bundle_hash: string;
  start_kind: StartKind;
  start_ref: string | null;
  /** Participant name to its kind, as declared by the definition. */
  participants: Record<string, string>;
  /** JSON Schema 2020-12 for the kickoff data, or null when the run starts without a form. */
  start_form: Record<string, unknown> | null;
  /** The Lucide icon name the process declares, or null (engine ADR-0121). */
  icon: string | null;
  /** The IANA zone of every time in its forms, or null (engine ADR-0130). */
  time_zone: string | null;
  /**
   * People the starter may pick, keyed by start form field. Empty unless the caller may start this
   * version (ADR-0110).
   */
  candidates: Record<string, Person[]>;
  /** Declared webhooks the process cannot use. Only the answer to a deployment has them. */
  unbound_webhooks?: string[] | null;
}

export interface DefinitionPage {
  items: DefinitionView[];
  next_cursor: string | null;
}

export interface StartRun {
  definition_id: string;
  kickoff: Record<string, unknown>;
  /** Optional, 1 to 120 characters that are not blank (ADR-0102). */
  name?: string;
}

/** Body of `POST /runs/{id}/name`. Only the starter may rename a run (ADR-0102). */
export interface RenameRun {
  name: string;
}

/**
 * Authorised reference data for a run. Each key is a step id. A null value means the step has
 * no record. Treat the values as reference for the reader, never as form prefill.
 */
export interface Deliverables {
  steps: Record<string, Record<string, unknown> | null>;
  /** The label of each step in `steps`, or null if the definition sets none. */
  names: Record<string, string | null>;
  /** The form's title of each field in `steps` that has one (ADR-0101). */
  labels: Record<string, Record<string, string>>;
  /** The fields of each step in `steps` that hold a link the engine checked (ADR-0082). */
  links: Record<string, string[]>;
  head_seq: number;
}

/** Where a membership came from. Only local memberships can be changed here (ADR-0003). */
export type MembershipSource = "local" | "oidc";

export interface MembershipRef {
  group_id: string;
  name: string;
  source: MembershipSource;
}

export interface UserView {
  id: string;
  display_name: string;
  is_active: boolean;
  groups: MembershipRef[];
}

/** An account in the admin list. `local_login` is true when it has a local password. */
export interface UserEntry extends UserView {
  local_login: boolean;
}

export interface MemberRef {
  user_id: string;
  display_name: string;
  is_active: boolean;
  source: MembershipSource;
}

export interface GroupView {
  id: string;
  name: string;
  members: MemberRef[];
}

/** A header or query parameter of a webhook. A null value stands for a stored secret (ADR-0112). */
export interface WebhookParameter {
  name: string;
  value: string | null;
  secret: boolean;
}

/** Every setting of a webhook. The engine clears a setting that is left out. */
export interface WebhookChange {
  description: string;
  url: string;
  /** The only process that may use the webhook, or null for all of them. */
  process: string | null;
  bearer: { value: string | null } | null;
  headers: WebhookParameter[];
  query: WebhookParameter[];
}

/** A webhook of the deployment. Secrets are never returned. */
export interface WebhookView extends WebhookChange {
  name: string;
  /** Processes whose latest version or running runs name the webhook. */
  used_by: string[];
}

/** A saved webhook. The signing secret is present only on creation. */
export interface WebhookResult extends WebhookView {
  secret: string | null;
}

export interface WebhookList {
  items: WebhookView[];
  next_cursor: string | null;
}

/** A webhook name that a process declares. `unbound` means that its events are not sent. */
export interface WebhookDeclaration {
  process: string;
  name: string;
  events: string[];
  status: "bound" | "unbound";
}

export interface WebhookDeclarationList {
  items: WebhookDeclaration[];
  next_cursor: string | null;
}

/** A login a process can name. No sign-in data (ADR-0114). */
export interface DirectoryPerson {
  provider: string;
  subject: string;
  display_name: string;
  is_active: boolean;
}

export interface DirectoryGroup {
  name: string;
  /** The logins of the group's members, with the same flag as `people`. */
  members: DirectoryPerson[];
}

/** The logins and groups a designer can name in a process (`GET /directory`). */
export interface Directory {
  people: DirectoryPerson[];
  groups: DirectoryGroup[];
}

export interface MembershipResult {
  changed: boolean;
}

/** Sign-in methods the deployment enables, from `GET /auth/methods`. */
export interface SignInMethods {
  oidc: boolean;
  local: boolean;
  password_min_length: number;
}

export interface LocalCredentials {
  username: string;
  password: string;
}
