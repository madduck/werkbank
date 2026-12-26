<script lang="ts">
  import { t } from "#lib/i18n/i18n.svelte";
  import type { MessageKey } from "#lib/i18n/en";
  import {
    needsZone,
    readDuration,
    writeDuration,
    type Due,
    type Unit,
  } from "./due";

  let {
    due,
    zone,
    onChange,
  }: {
    due: Due | null;
    zone?: string;
    onChange: (due: Due | null) => void;
  } = $props();

  const UNITS: Record<Unit, MessageKey> = {
    hours: "designer.due.hours",
    days: "designer.due.days",
    weeks: "designer.due.weeks",
  };

  const duration = $derived(
    due?.kind === "after" ? readDuration(due.text) : null,
  );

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
  {#if due?.kind === "after" && duration}
    <div class="flex gap-2">
      <input
        class={control}
        type="number"
        min="1"
        max="9999"
        required
        aria-label={t("designer.due.amount")}
        value={duration.amount}
        onchange={(e) => {
          if (e.currentTarget.reportValidity())
            onChange({
              kind: "after",
              text: writeDuration(e.currentTarget.valueAsNumber, duration.unit),
            });
        }}
      />
      <select
        class={control}
        aria-label={t("designer.due.unit")}
        value={duration.unit}
        onchange={(e) =>
          onChange({
            kind: "after",
            text: writeDuration(duration.amount, e.currentTarget.value as Unit),
          })}
      >
        {#each Object.entries(UNITS) as [unit, label] (unit)}
          <option value={unit}>{t(label)}</option>
        {/each}
      </select>
    </div>
  {:else if due?.kind === "after"}
    <input
      class={control}
      aria-label={t("designer.due.duration")}
      value={due.text}
      onchange={(e) =>
        onChange({ kind: "after", text: e.currentTarget.value.trim() })}
    />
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
  {#if due && !zone && needsZone(due)}
    <p role="alert" class="text-danger">{t("designer.due.setZone")}</p>
  {/if}
  <p id="due-help" class="text-muted">
    {due?.kind === "at" ? t("designer.due.atHelp") : t("designer.due.help")}
  </p>
</fieldset>
