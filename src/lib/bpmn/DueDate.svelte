<script lang="ts">
  import { t } from "#lib/i18n/i18n.svelte";
  import type { MessageKey } from "#lib/i18n/en";
  import {
    needsZone,
    readDuration,
    writeDuration,
    type Due,
    type Escalation,
    type Unit,
  } from "./due";
  import type { Values } from "./extensions";

  let {
    due,
    zone,
    onChange,
    escalation,
    vote,
    people,
    onEscalate,
  }: {
    due: Due | null;
    zone?: string;
    onChange: (due: Due | null) => void;
    escalation: Escalation;
    /** A vote can only close at its due date. Nobody takes it over. */
    vote: boolean;
    /** Who can take over. Each key is the JSON of `source` and `ref`. */
    people: { key: string; label: string }[];
    onEscalate: (escalation: Escalation) => void;
  } = $props();

  const UNITS: Record<Unit, MessageKey> = {
    hours: "designer.due.hours",
    days: "designer.due.days",
    weeks: "designer.due.weeks",
  };

  const none = $derived(!escalation.assigns.length && !escalation.ends);

  /** Replaces one handover, or adds one at the end. */
  function assign(index: number, values: Values) {
    const assigns = [...escalation.assigns];
    assigns[index] = values;
    onEscalate({ ...escalation, assigns });
  }
  const keyOf = ({ source, ref }: Values) => JSON.stringify({ source, ref });

  function setKind(kind: string) {
    if (kind === "after") onChange({ kind, text: writeDuration(5, "days") });
    else if (kind === "at") {
      const day = new Date();
      day.setUTCDate(day.getUTCDate() + 7);
      onChange({ kind, text: `${day.toISOString().slice(0, 10)}T17:00` });
    } else onChange(null);
  }

  const control =
    "min-h-11 w-full rounded-md border border-control bg-surface px-3 text-fg";
</script>

{#snippet time(text: string, label: string, set: (text: string) => void)}
  {const duration = $derived(readDuration(text))}
  {#if duration}
    <div class="flex gap-2">
      <input
        class={control}
        type="number"
        min="1"
        max="9999"
        required
        aria-label={label}
        value={duration.amount}
        onchange={(e) => {
          if (e.currentTarget.reportValidity())
            set(writeDuration(e.currentTarget.valueAsNumber, duration.unit));
        }}
      />
      <select
        class={control}
        aria-label={t("designer.due.unit")}
        value={duration.unit}
        onchange={(e) =>
          set(writeDuration(duration.amount, e.currentTarget.value as Unit))}
      >
        {#each Object.entries(UNITS) as [unit, name] (unit)}
          <option value={unit}>{t(name)}</option>
        {/each}
      </select>
    </div>
  {:else}
    <input
      class={control}
      aria-label={t("designer.due.duration")}
      value={text}
      onchange={(e) => set(e.currentTarget.value.trim())}
    />
  {/if}
{/snippet}

<fieldset class="space-y-3">
  <legend class="mb-1 font-medium">{t("designer.due.title")}</legend>
  <select
    class={control}
    aria-label={t("designer.due.title")}
    aria-describedby="due-help"
    value={due?.kind ?? ""}
    onchange={(e) => setKind(e.currentTarget.value)}
  >
    <option value="">{t("designer.due.none")}</option>
    <option value="after">{t("designer.due.after")}</option>
    <option value="at">{t("designer.due.at")}</option>
  </select>
  {#if due?.kind === "after"}
    {@render time(due.text, t("designer.due.amount"), (text) =>
      onChange({ kind: "after", text }),
    )}
  {:else if due}
    <label class="block">
      {t("designer.due.time", { zone: zone ?? "" })}
      <input
        class={control}
        type="datetime-local"
        required
        min="2000-01-01T00:00"
        max="9999-12-30T23:59"
        value={due.text.replace(" ", "T")}
        onchange={(e) => {
          if (e.currentTarget.reportValidity())
            onChange({ kind: "at", text: e.currentTarget.value });
        }}
      />
    </label>
  {/if}
  {#if due && !zone && (needsZone(due) || escalation.assigns.some( (a) => /[DW]/.test(a.within ?? "") ))}
    <p role="alert" class="text-danger">{t("designer.due.setZone")}</p>
  {/if}
  <p id="due-help" class="text-muted">
    {due?.kind === "at" ? t("designer.due.atHelp") : t("designer.due.help")}
  </p>
</fieldset>

{#if due}
  <fieldset class="space-y-3">
    <legend class="mb-1 font-medium">{t("designer.escalate.title")}</legend>
    {#if none}<p class="text-muted">{t("designer.escalate.nothing")}</p>{/if}
    {#if !vote}
      <ol class="space-y-3">
        {#each escalation.assigns as handover, n (n)}
          <li class="space-y-2 rounded-md border border-border p-3">
            <label class="block">
              <span class="mb-1 block">{t("designer.escalate.to")}</span>
              <select
                class={control}
                value={keyOf(handover)}
                onchange={(e) =>
                  assign(n, {
                    ...JSON.parse(e.currentTarget.value),
                    within: handover.within ?? "",
                  })}
              >
                {#if !people.some((p) => p.key === keyOf(handover))}
                  <option value={keyOf(handover)} disabled>
                    {t("designer.gone")}
                  </option>
                {/if}
                {#each people as p (p.key)}
                  <option value={p.key}>{p.label}</option>
                {/each}
              </select>
            </label>
            {@render time(
              handover.within ?? "",
              t("designer.escalate.within"),
              (within) => assign(n, { ...handover, within }),
            )}
            <button
              type="button"
              class="min-h-11 text-sm underline underline-offset-2"
              aria-label={t("designer.escalate.removeNamed", { number: n + 1 })}
              onclick={() =>
                onEscalate({
                  ...escalation,
                  assigns: escalation.assigns.filter((_, i) => i !== n),
                })}
            >
              {t("designer.escalate.remove")}
            </button>
          </li>
        {/each}
      </ol>
      <button
        type="button"
        class="min-h-11 rounded-md border border-control px-4"
        onclick={() =>
          assign(escalation.assigns.length, {
            ...JSON.parse(people[people.length > 1 ? 1 : 0].key),
            within: "P2D",
          })}
      >
        {t("designer.escalate.add")}
      </button>
    {/if}
    <label class="flex min-h-11 items-center gap-2">
      <input
        type="checkbox"
        checked={escalation.ends}
        aria-describedby="escalate-help"
        onchange={(e) =>
          onEscalate({ ...escalation, ends: e.currentTarget.checked })}
      />
      {t(vote ? "designer.escalate.close" : "designer.escalate.end")}
    </label>
    <p id="escalate-help" class="text-muted">
      {t(vote ? "designer.escalate.vote" : "designer.escalate.help")}
    </p>
  </fieldset>
{/if}
