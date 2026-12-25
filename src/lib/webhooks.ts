import { ApiError } from "#lib/api/client";
import type {
  WebhookChange,
  WebhookParameter,
  WebhookView,
} from "#lib/api/types";
import type { MessageKey } from "#lib/i18n/en";
import { t } from "#lib/i18n/i18n.svelte";

/** A secret or plain value in the form. The engine never sends a stored secret. */
export interface DraftValue {
  name: string;
  value: string;
  secret: boolean;
  /** The name under which the engine holds a secret, or null if it holds none. */
  stored: string | null;
}

export interface Draft {
  name: string;
  description: string;
  url: string;
  /** The only process that may use the webhook, or an empty string for all of them. */
  process: string;
  /** Null if the webhook sends no bearer token. */
  bearer: DraftValue | null;
  headers: DraftValue[];
  query: DraftValue[];
}

const draftValue = ({ name, value, secret }: WebhookParameter): DraftValue => ({
  name,
  value: value ?? "",
  secret,
  stored: secret ? name : null,
});

export const blankValue = (secret = false): DraftValue => ({
  name: "",
  value: "",
  secret,
  stored: null,
});

/** Fills the form from a webhook, or empty for a new one. */
export function draftOf(webhook: WebhookView | null, name = ""): Draft {
  return {
    name: webhook?.name ?? name,
    description: webhook?.description ?? "",
    url: webhook?.url ?? "",
    process: webhook?.process ?? "",
    bearer: webhook?.bearer ? { ...blankValue(true), stored: "" } : null,
    headers: webhook?.headers.map(draftValue) ?? [],
    query: webhook?.query.map(draftValue) ?? [],
  };
}

function origin(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** Whether the address names another host or port, so the engine will not keep the secrets. */
export const isMoved = (before: string, after: string): boolean =>
  origin(before) !== origin(after);

/** Whether an empty field means "keep the stored secret". */
export const keepsStored = (item: DraftValue, moved: boolean): boolean =>
  item.secret && item.stored === item.name && !moved;

/** The request for a draft. An empty secret keeps the stored one. */
export function changeOf(draft: Draft): WebhookChange {
  const parameter = ({ name, value, secret }: DraftValue) => ({
    name: name.trim(),
    value: secret && value === "" ? null : value,
    secret,
  });
  return {
    description: draft.description.trim(),
    url: draft.url.trim(),
    process: draft.process || null,
    bearer: draft.bearer && { value: draft.bearer.value || null },
    headers: draft.headers.map(parameter),
    query: draft.query.map(parameter),
  };
}

/** Whether a process may use a webhook. */
export const usableBy = (webhook: WebhookView, process: string): boolean =>
  webhook.process === null || webhook.process === process;

const PROBLEMS: Record<string, MessageKey> = {
  webhook_exists: "webhooks.problem.webhook_exists",
  webhook_target_refused: "webhooks.problem.webhook_target_refused",
  webhook_process_unknown: "webhooks.problem.webhook_process_unknown",
  webhook_secret_required: "webhooks.problem.webhook_secret_required",
};

const FIELDS: Record<string, MessageKey> = {
  name: "webhooks.problem.name",
  url: "webhooks.problem.url",
  headers: "webhooks.problem.headers",
  query: "webhooks.problem.query",
  value: "webhooks.problem.value",
};

/** Says what to do about a refused change. */
export function webhookProblem(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.problem && PROBLEMS[error.problem])
      return t(PROBLEMS[error.problem]);
    const field = Object.keys(error.fields ?? {}).find((key) => FIELDS[key]);
    if (field) return t(FIELDS[field]);
    if (error.status === 403) return t("common.designersOnlyAction");
    if (error.status === 404) return t("webhooks.problem.gone");
  }
  return t("webhooks.problem.saveFailed");
}
