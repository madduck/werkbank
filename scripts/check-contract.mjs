// Checks that the operations and fields Werkbank relies on exist in the engine's OpenAPI document.
// Run after refreshing contract/openapi.json from the engine's /openapi.json.
import { readFileSync } from "node:fs";

const spec = JSON.parse(
  readFileSync(new URL("../contract/openapi.json", import.meta.url), "utf8"),
);
const failures = [];

function need(condition, message) {
  if (!condition) failures.push(message);
}

// Operations used by src/lib/api/endpoints.ts and the auth helpers.
const operations = [
  ["get", "/api/v1/auth/methods"],
  ["get", "/api/v1/auth/me"],
  ["put", "/api/v1/auth/me/locale"],
  ["get", "/api/v1/auth/me/preferences/{client}"],
  ["patch", "/api/v1/auth/me/preferences/{client}"],
  ["post", "/api/v1/auth/logout"],
  ["post", "/api/v1/auth/refresh"],
  ["get", "/api/v1/activations"],
  ["post", "/api/v1/activations/{id}/close"],
  ["get", "/api/v1/tasks"],
  ["get", "/api/v1/tasks/{id}"],
  ["post", "/api/v1/tasks/{id}/submissions"],
  ["get", "/api/v1/runs"],
  ["get", "/api/v1/runs/{id}"],
  ["get", "/api/v1/runs/{id}/activations"],
  ["get", "/api/v1/runs/{id}/deliverables"],
  ["post", "/api/v1/runs"],
  ["get", "/api/v1/runs/{id}/tasks"],
  ["get", "/api/v1/webhooks"],
  ["put", "/api/v1/webhooks/{name}"],
  ["delete", "/api/v1/webhooks/{name}"],
  ["get", "/api/v1/webhook-declarations"],
  ["post", "/api/v1/runs/{id}/name"],
  ["post", "/api/v1/runs/{id}/revert"],
  ["post", "/api/v1/runs/{id}/revert/undo"],
  ["post", "/api/v1/runs/{id}/cancel"],
  ["post", "/api/v1/runs/{id}/archive"],
  ["get", "/api/v1/definitions"],
  ["get", "/api/v1/definitions/{id}"],
  ["post", "/api/v1/definitions"],
  ["post", "/api/v1/definitions/validate"],
  ["get", "/api/v1/definitions/{id}/bundle"],
  ["get", "/api/v1/definitions/{id}/xml"],
  ["delete", "/api/v1/groups/{group}"],
  ["post", "/api/v1/users/{user_id}/deactivate"],
  ["post", "/api/v1/users/{user_id}/reactivate"],
  ["post", "/api/v1/users/{user_id}/display-name"],
  ["post", "/api/v1/users/{user_id}/password"],
  ["get", "/api/v1/users"],
  ["post", "/api/v1/users"],
  ["get", "/api/v1/groups"],
  ["get", "/api/v1/directory"],
  ["post", "/api/v1/groups"],
  ["put", "/api/v1/users/{user_id}/local-groups/{group}"],
  ["delete", "/api/v1/users/{user_id}/local-groups/{group}"],
];
for (const [method, path] of operations) {
  need(
    spec.paths?.[path]?.[method],
    `missing operation ${method.toUpperCase()} ${path}`,
  );
}

// Creation endpoints must take an Idempotency-Key header.
for (const [method, path] of [
  ["post", "/api/v1/users"],
  ["post", "/api/v1/groups"],
  ["post", "/api/v1/definitions"],
  ["post", "/api/v1/tasks/{id}/submissions"],
  ["post", "/api/v1/activations/{id}/close"],
  ["post", "/api/v1/users/{user_id}/reactivate"],
  ["post", "/api/v1/users/{user_id}/display-name"],
  ["post", "/api/v1/runs/{id}/name"],
  ["post", "/api/v1/runs/{id}/revert"],
  ["post", "/api/v1/runs/{id}/revert/undo"],
  ["post", "/api/v1/runs/{id}/cancel"],
  ["post", "/api/v1/runs/{id}/archive"],
]) {
  const header = spec.paths?.[path]?.[method]?.parameters?.some(
    (p) => p.name === "Idempotency-Key" && p.in === "header",
  );
  need(
    header,
    `${method.toUpperCase()} ${path} no longer declares Idempotency-Key`,
  );
}

// Submissions must carry an Idempotency-Key header parameter.
const submit = spec.paths?.["/api/v1/tasks/{id}/submissions"]?.post;
need(
  submit?.parameters?.some(
    (p) => p.name === "Idempotency-Key" && p.in === "header",
  ),
  "submissions no longer declare the Idempotency-Key header",
);

// Fields that src/lib/api/types.ts relies on, and that the spec marks as required.
const schemas = spec.components?.schemas ?? {};
const expectRequired = {
  TaskView: [
    "id",
    "run_id",
    "step_name",
    "action_label",
    "done_label",
    "status",
    "head_seq",
    "deadline_at",
    "form",
    "time_zone",
    "inputs",
    "returned",
    "previous",
    "candidates",
    "unapproved",
    "can_block",
    "can_abstain",
    "next_escalation",
    "handed_over",
  ],
  RunView: ["id", "name", "status", "head_seq", "active_steps", "results"],
  OpenVote: [
    "activation_id",
    "run_id",
    "head_seq",
    "step_id",
    "step_name",
    "deadline_at",
    "next_escalation",
    "tally",
  ],
  Tally: ["needed", "approvals", "blocks", "abstentions", "waiting"],
  RunProgress: ["items", "upcoming", "reverts", "head_seq"],
  RevertView: [
    "by",
    "at",
    "reason",
    "step_id",
    "step_name",
    "undone_by",
    "can_undo",
    "discards",
    "blocked_step_id",
    "blocked_step_name",
    "blocked_outcome",
  ],
  RevertRun: ["target_step", "reason", "head_seq"],
  UndoRevert: ["head_seq", "reason"],
  ActivationView: [
    "id",
    "step_id",
    "step_name",
    "status",
    "activated_at",
    "closed_at",
    "waiting_on",
    "done_by",
    "undoes",
    "tally",
    "can_close",
    "next_escalation",
    "out_of_time",
  ],
  Contributor: ["id", "display_name", "proxy"],
  StepRef: ["id", "name"],
  TaskPage: ["items", "next_cursor"],
  RunPage: ["items", "next_cursor"],
  Submission: ["head_seq", "data", "reason"],
  RunTaskList: ["items", "next_cursor"],
  WebhookList: ["items", "next_cursor"],
  WebhookView: [
    "name",
    "description",
    "url",
    "process",
    "bearer",
    "headers",
    "query",
    "used_by",
  ],
  WebhookResult: ["name", "secret"],
  WebhookParameter: ["name", "value", "secret"],
  WebhookDeclarationList: ["items", "next_cursor"],
  WebhookDeclaration: ["process", "name", "events", "status"],
  DefinitionView: [
    "id",
    "name",
    "version",
    "participants",
    "start_form",
    "icon",
    "time_zone",
    "candidates",
    "unbound_webhooks",
  ],
  ActiveStep: ["id", "name", "deadline_at", "waiting_on"],
  CurrentUser: ["id", "display_name", "email", "groups", "is_admin", "locale"],
  SignInMethods: ["oidc", "local", "password_min_length"],
  LocaleChange: ["locale"],
  Deliverables: ["steps", "names", "labels", "links", "head_seq"],
  CancelRun: ["reason"],
  RenameRun: ["name"],
  UserView: ["id", "display_name", "is_active", "groups"],
  UserEntry: ["id", "display_name", "is_active", "groups", "local_login"],
  UserPage: ["items", "next_cursor"],
  GroupView: ["id", "name", "members"],
  GroupPage: ["items", "next_cursor"],
  MembershipResult: ["changed"],
  LocalCredentials: ["username", "password"],
};
for (const [name, fields] of Object.entries(expectRequired)) {
  const schema = schemas[name];
  need(schema, `missing schema ${name}`);
  if (!schema) continue;
  for (const field of fields) {
    need(schema.properties?.[field], `${name} has no field ${field}`);
  }
}

// Shapes the client depends on.
need(
  schemas.RunView?.properties?.active_steps?.items?.$ref?.endsWith(
    "/ActiveStep",
  ),
  "RunView.active_steps no longer lists ActiveStep objects",
);
need(
  schemas.TaskPage?.properties?.items?.type === "array",
  "TaskPage.items is no longer an array",
);

// Paged list routes take `limit` and `cursor`, so the client can read every page.
// The cursor is an opaque string: the client sends it back unchanged, so it must not be a UUID.
for (const path of [
  "/api/v1/runs",
  "/api/v1/tasks",
  "/api/v1/runs/{id}/tasks",
  "/api/v1/webhook-declarations",
]) {
  const parameters = spec.paths?.[path]?.get?.parameters ?? [];
  const query = parameters.filter((p) => p.in === "query").map((p) => p.name);
  need(
    query.includes("limit") && query.includes("cursor"),
    `GET ${path} no longer takes limit and cursor`,
  );
  const kinds =
    parameters.find((p) => p.name === "cursor")?.schema?.anyOf ?? [];
  need(
    kinds.some((s) => s.type === "string") &&
      !kinds.some((s) => s.format === "uuid"),
    `GET ${path} cursor is no longer an opaque string`,
  );
}

need(
  spec.paths?.["/api/v1/auth/login"]?.get?.parameters?.some(
    (p) => p.name === "failure_to",
  ),
  "GET /api/v1/auth/login no longer takes failure_to",
);

for (const name of ["status", "team"]) {
  need(
    spec.paths?.["/api/v1/runs"]?.get?.parameters?.some(
      (p) => p.name === name && p.in === "query",
    ),
    `GET /api/v1/runs no longer takes ${name}`,
  );
}

// The editor names the version it started from, so an outdated edit is refused.
for (const path of ["/api/v1/definitions", "/api/v1/definitions/validate"]) {
  need(
    spec.paths?.[path]?.post?.parameters?.some(
      (p) => p.name === "base" && p.in === "query",
    ),
    `POST ${path} no longer takes base`,
  );
}

if (failures.length) {
  console.error("Contract check failed:");
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(
  `Contract check passed: ${operations.length} operations, ${Object.keys(expectRequired).length} schemas.`,
);
