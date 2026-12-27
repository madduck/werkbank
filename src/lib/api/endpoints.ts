import { API_ORIGIN } from "#lib/config";
import { createClient } from "./client";
import { readPages } from "./paging";
import type {
  CancelRun,
  CurrentUser,
  RenameRun,
  DefinitionPage,
  DefinitionView,
  Deliverables,
  Directory,
  GroupView,
  LocalCredentials,
  MembershipResult,
  RunPage,
  RunProgress,
  RunTaskList,
  OpenVote,
  RunView,
  SignInMethods,
  StartRun,
  StoredPreferences,
  Submission,
  TaskPage,
  TaskView,
  UserEntry,
  UserView,
  WebhookChange,
  WebhookDeclaration,
  WebhookResult,
  WebhookView,
} from "./types";

const api = createClient({ origin: API_ORIGIN });
const q = encodeURIComponent;

export const getMe = () => api.request<CurrentUser>("/auth/me");

/** Stores the user's language, or null for no choice. */
export const saveLocale = (locale: string | null) =>
  api.request<void>("/auth/me/locale", { method: "PUT", body: { locale } });

export const getPreferences = () =>
  api.request<StoredPreferences>("/auth/me/preferences/werkbank");

/** Changes only the keys it is given. */
export const savePreferences = (changes: StoredPreferences) =>
  api.request<StoredPreferences>("/auth/me/preferences/werkbank", {
    method: "PATCH",
    body: changes,
  });

export const logout = () =>
  api.request<void>("/auth/logout", { method: "POST" });

/** Enabled sign-in methods and the password minimum. Needs no sign-in. */
export const getSignInMethods = () =>
  api.request<SignInMethods>("/auth/methods");

/** Waiting tasks for the caller, soonest deadline first (nulls last), then start time, then ID. */
export const listTasks = (cursor?: string | null) =>
  api.request<TaskPage>(
    `/tasks?limit=50${cursor ? `&cursor=${q(cursor)}` : ""}`,
  );

export const getTask = (id: string) => api.request<TaskView>(`/tasks/${q(id)}`);

/** All of the caller's waiting tasks in one run, so an open step can link to its task. */
export const listWaitingInRun = (runId: string) =>
  all<TaskView>(`/tasks?run=${q(runId)}`);

export const submitTask = (
  id: string,
  body: Submission,
  idempotencyKey: string,
) =>
  api.request<RunView>(`/tasks/${q(id)}/submissions`, {
    method: "POST",
    body,
    idempotencyKey,
  });

/**
 * One page of the runs the caller can see, latest activity first. `current` runs are running or
 * cancelled. Archived runs are only in their own list (ADR-0087). `team` keeps runs that wait on
 * that group, and shows nobody a run they could not see before (ADR-0075).
 */
export const listRuns = (
  list: "current" | "completed" | "archived",
  cursor?: string | null,
  team?: string | null,
) =>
  api.request<RunPage>(
    `/runs?limit=50&${RUN_LISTS[list]}${team ? `&team=${q(team)}` : ""}${cursor ? `&cursor=${q(cursor)}` : ""}`,
  );

const RUN_LISTS = {
  current: "status=running&status=cancelled",
  completed: "status=completed",
  archived: "archived=true",
};

export const getRun = (id: string) => api.request<RunView>(`/runs/${q(id)}`);

/** The finished, open and coming steps of a run, for everyone who can see it (ADR-0123). */
export const getProgress = (runId: string) =>
  api.request<RunProgress>(`/runs/${q(runId)}/activations`);

/** Stops a running run. Refused with 409 `run_not_running` for any other state (ADR-0087). */
export const cancelRun = (
  runId: string,
  body: CancelRun,
  idempotencyKey: string,
) =>
  api.request<RunView>(`/runs/${q(runId)}/cancel`, {
    method: "POST",
    body,
    idempotencyKey,
  });

/** Gives a run a new name. Only its starter may do so (ADR-0102). */
export const renameRun = (
  runId: string,
  body: RenameRun,
  idempotencyKey: string,
) =>
  api.request<RunView>(`/runs/${q(runId)}/name`, {
    method: "POST",
    body,
    idempotencyKey,
  });

/** Sends a run back to a finished step (ADR-0124). `headSeq` is the revision the reader saw. */
export const revertRun = (
  runId: string,
  step: string,
  reason: string,
  headSeq: number,
  idempotencyKey: string,
) =>
  api.request<RunView>(`/runs/${q(runId)}/revert`, {
    method: "POST",
    body: { target_step: step, reason, head_seq: headSeq },
    idempotencyKey,
  });

/** Undoes the latest revert. A reason is needed if that sets newer work aside. */
export const undoRevert = (
  runId: string,
  reason: string | null,
  headSeq: number,
  idempotencyKey: string,
) =>
  api.request<RunView>(`/runs/${q(runId)}/revert/undo`, {
    method: "POST",
    body: { head_seq: headSeq, reason },
    idempotencyKey,
  });

/** All open votes that the caller may close, oldest first (ADR-0129). */
export const listAllOpenVotes = () => all<OpenVote>("/activations");

/** Closes a vote with the answers it has. Refused with 409 if someone has voted since `headSeq`. */
export const closeVote = (
  activationId: string,
  headSeq: number,
  idempotencyKey: string,
) =>
  api.request<RunView>(`/activations/${q(activationId)}/close`, {
    method: "POST",
    body: { head_seq: headSeq },
    idempotencyKey,
  });

/** Hides a cancelled run from the default list. Refused with 409 for other states (ADR-0087). */
export const archiveRun = (runId: string, idempotencyKey: string) =>
  api.request<RunView>(`/runs/${q(runId)}/archive`, {
    method: "POST",
    idempotencyKey,
  });

/** One page of open tasks in a run with their assignees. Administrators and auditors only. */
export const listRunTasks = (runId: string, cursor?: string | null) =>
  api.request<RunTaskList>(
    `/runs/${q(runId)}/tasks?limit=50${cursor ? `&cursor=${q(cursor)}` : ""}`,
  );

/** Reads every page of a list. */
async function all<T>(path: string): Promise<T[]> {
  const start = `${path}${path.includes("?") ? "&" : "?"}limit=200`;
  const { items } = await readPages<T>(
    (cursor) => api.request(`${start}${cursor ? `&cursor=${q(cursor)}` : ""}`),
    () => Infinity,
  );
  return items;
}

/** Every webhook of the deployment. Designers and administrators only (ADR-0112). */
export const listAllWebhooks = () => all<WebhookView>("/webhooks");

/** Every webhook name that the latest version of a process declares. */
export const listAllWebhookDeclarations = () =>
  all<WebhookDeclaration>("/webhook-declarations");

/** Creates a webhook, or replaces every setting of an existing one. */
export const saveWebhook = (
  name: string,
  body: WebhookChange,
  create: boolean,
) =>
  api.request<WebhookResult>(
    `/webhooks/${q(name)}${create ? "?create=true" : ""}`,
    { method: "PUT", body },
  );

export const deleteWebhook = (name: string) =>
  api.request<void>(`/webhooks/${q(name)}`, { method: "DELETE" });

/** Start a run from a deployed version, with optional kickoff data. */
export const startRun = (body: StartRun, idempotencyKey: string) =>
  api.request<RunView>("/runs", { method: "POST", body, idempotencyKey });

/** One page of deployed versions, newest first. */
export const listDefinitions = (cursor?: string | null) =>
  api.request<DefinitionPage>(
    `/definitions?limit=50${cursor ? `&cursor=${q(cursor)}` : ""}`,
  );

/** Every deployed version, newest first. */
export const listAllDefinitions = () => all<DefinitionView>("/definitions");

const BPMN = "application/bpmn+xml";

/** The version an edit started from, or `none` for a new process (engine ADR-0108). */
export type DefinitionBase = string;

/** Deploys edited BPMN as the next version. The engine keeps the other files of `base`. */
export const deployDefinition = (
  xml: string,
  base: DefinitionBase,
  idempotencyKey: string,
) =>
  api.request<DefinitionView>(`/definitions?base=${q(base)}`, {
    method: "POST",
    body: xml,
    contentType: BPMN,
    idempotencyKey,
  });

/** Checks BPMN as a deployment does, and stores nothing. Throws an ApiError for the first fault. */
export const validateDefinition = (xml: string, base: DefinitionBase) =>
  api.request<void>(`/definitions/validate?base=${q(base)}`, {
    method: "POST",
    body: xml,
    contentType: BPMN,
  });

/** The latest version of each process the caller may start, newest first. */
export const listStartable = (cursor?: string | null) =>
  api.request<DefinitionPage>(
    `/definitions?limit=50&startable=true${cursor ? `&cursor=${q(cursor)}` : ""}`,
  );

/** Every process the caller may start, in the order the engine gives. */
export const listAllStartable = () =>
  all<DefinitionView>("/definitions?startable=true");

export const getDefinition = (id: string) =>
  api.request<DefinitionView>(`/definitions/${q(id)}`);

/** Active logins and group names a process can name. Designers and administrators only (ADR-0114). */
export const getDirectory = () => api.request<Directory>("/directory");

/** Authorised reference data for the caller. 404 for a run they cannot see (ADR-0074). */
export const getDeliverables = (runId: string) =>
  api.request<Deliverables>(`/runs/${q(runId)}/deliverables`);

/** Every account. The group pickers offer them, so a missing page would hide people. */
export const listAllUsers = () => all<UserEntry>("/users");

export const createUser = (body: LocalCredentials, idempotencyKey: string) =>
  api.request<UserView>("/users", { method: "POST", body, idempotencyKey });

export const listAllGroups = () => all<GroupView>("/groups");

export const createGroup = (name: string, idempotencyKey: string) =>
  api.request<GroupView>("/groups", {
    method: "POST",
    body: { name },
    idempotencyKey,
  });

/** Deletes a group no definition names. Refused for Administrators (409 `group_protected`). */
export const deleteGroup = (name: string) =>
  api.request<MembershipResult>(`/groups/${q(name)}`, { method: "DELETE" });

/** Ends an account and its sessions. The reason is kept with the account's history. */
export const deactivateUser = (
  userId: string,
  reason: string,
  idempotencyKey: string,
) =>
  api.request<MembershipResult>(`/users/${q(userId)}/deactivate`, {
    method: "POST",
    body: { reason },
    idempotencyKey,
  });

/** Sets an ended account active again. Its sessions stay ended, so the person signs in again. */
export const reactivateUser = (userId: string, idempotencyKey: string) =>
  api.request<void>(`/users/${q(userId)}/reactivate`, {
    method: "POST",
    idempotencyKey,
  });

/** Changes a local account's display name. Holders rename themselves; administrators rename any local account. */
export const setDisplayName = (
  userId: string,
  displayName: string,
  idempotencyKey: string,
) =>
  api.request<void>(`/users/${q(userId)}/display-name`, {
    method: "POST",
    body: { display_name: displayName },
    idempotencyKey,
  });

/**
 * Sets a local account's password. Administrators need not give the current one. Holders must give
 * it to change their own, and an undefined value is left out of the body.
 */
export const setPassword = (
  userId: string,
  password: string,
  idempotencyKey: string,
  currentPassword?: string,
) =>
  api.request<void>(`/users/${q(userId)}/password`, {
    method: "POST",
    body: { password, current_password: currentPassword },
    idempotencyKey,
  });

/** The stored bundle of a deployed version, as a ZIP. Designers and administrators only. */
export const downloadBundle = (definitionId: string) =>
  api.download(`/definitions/${q(definitionId)}/bundle`);

/** The deployed BPMN of a version, as XML text. Designers and administrators only. */
export const getDefinitionXml = (definitionId: string) =>
  api.text(`/definitions/${q(definitionId)}/xml`);

/** Adds or removes a local group membership. The engine reports whether anything changed. */
export const setMembership = (userId: string, group: string, add: boolean) =>
  api.request<MembershipResult>(
    `/users/${q(userId)}/local-groups/${q(group)}`,
    {
      method: add ? "PUT" : "DELETE",
    },
  );
