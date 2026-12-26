<script lang="ts">
  import { onMount } from "svelte";
  import { MultiSelect, type Option } from "svelte-widgets";
  import { listAllWebhooks } from "#lib/api/endpoints";
  import type { WebhookView } from "#lib/api/types";
  import { t } from "#lib/i18n/i18n.svelte";
  import { selectLabels } from "#lib/select-labels";
  import { usableBy } from "#lib/webhooks";
  import type { Values } from "./extensions";
  import { EVENTS, eventOf, toggleToken, tokensOf } from "./webhook-events";

  let {
    hooks,
    process,
    steps,
    onChange,
  }: {
    hooks: Values[];
    /** The name of the process, which decides what webhooks it may use. */
    process: string;
    steps: { id: string; name: string }[];
    onChange: (hooks: Values[]) => void;
  } = $props();

  let webhooks = $state<WebhookView[] | null>(null);
  let failed = $state(false);
  const usable = $derived((webhooks ?? []).filter((w) => usableBy(w, process)));

  async function load() {
    try {
      webhooks = await listAllWebhooks();
      failed = false;
    } catch {
      // Signing in would lose the work, so this is only reported.
      failed = true;
    }
  }
  onMount(load);

  function change(index: number, values: Values) {
    onChange(hooks.map((h, i) => (i === index ? { ...h, ...values } : h)));
  }

  const isStepEvent = (event: string) =>
    EVENTS.find((e) => e.name === event)?.step ?? false;

  function stepName(id: string): string {
    const step = steps.find((s) => s.id === id);
    return step ? step.name || id : t("designer.hook.missingStep", { id });
  }

  /** `Event` alone for an event without steps, else `Event · step`, as in `TaskCreated · Review`. */
  function labelOf(token: string): string {
    const [event, id] = token.split("::");
    if (!isStepEvent(event)) return token;
    const what = id === undefined ? t("designer.hook.everyStep") : stepName(id);
    return `${event} · ${what}`;
  }

  /**
   * One group per step event. Its header selects every step, which stores the event alone, and
   * its steps cannot then be picked one by one. With no steps, the group holds only that choice.
   */
  function optionsFor(events: string) {
    const tokens = tokensOf(events);
    return EVENTS.flatMap((e) => {
      if (!e.step) return [{ label: e.name, value: e.name }];
      if (steps.length === 0)
        return [{ label: labelOf(e.name), value: e.name, group: e.name }];
      return steps.map((s) => {
        const token = `${e.name}::${s.id}`;
        return {
          label: labelOf(token),
          value: token,
          group: e.name,
          disabled: tokens.includes(e.name),
        };
      });
    });
  }

  const tokenOf = (option: Option) =>
    String(typeof option === "object" ? option.value : option);

  const button = "min-h-11 rounded-md border border-control px-3";
</script>

<!-- Webhooks are managed in another tab, so read them again on return. -->
<svelte:window onfocus={load} />

<fieldset class="space-y-3">
  <legend class="mb-2 font-medium">{t("nav.webhooks")}</legend>
  <p class="text-muted">
    {t("designer.hook.intro")}
    <a href="/webhooks" target="_blank" class="underline underline-offset-2">
      {t("designer.hook.manage")}
    </a>
  </p>
  {#if failed}
    <p role="alert" class="text-danger">
      {t("designer.hook.loadFailed")}
    </p>
  {/if}
  {#each hooks as hook, i (i)}
    {const chosen = $derived(webhooks?.find((w) => w.name === hook.name))}
    {const available = $derived(usable.some((w) => w.name === hook.name))}
    {const options = $derived(optionsFor(hook.events ?? ""))}
    <div class="space-y-3 rounded-md border border-border p-3">
      <label class="block">
        <span class="mb-1 block">
          {t("designer.hook.nth", { number: i + 1 })}
        </span>
        <select
          class="min-h-11 w-full rounded-md border border-control bg-surface px-3 text-fg"
          value={hook.name ?? ""}
          aria-describedby={`webhook-${i}-note`}
          onchange={(e) => change(i, { name: e.currentTarget.value })}
        >
          <option value="" disabled>{t("designer.hook.choose")}</option>
          {#if hook.name && !available}
            <option value={hook.name}>{hook.name}</option>
          {/if}
          {#each usable.filter((w) => w.name === hook.name || !hooks.some((h) => h.name === w.name)) as w (w.name)}
            <option value={w.name}>{w.name}</option>
          {/each}
        </select>
      </label>
      <p id={`webhook-${i}-note`} class="break-words text-muted">
        {#if available && chosen}
          {#if chosen.description}<span class="block">
              {chosen.description}
            </span>{/if}
          {t("designer.hook.sendsTo", { host: new URL(chosen.url).host })}
        {:else if hook.name && chosen}
          {t("designer.hook.notAllowed")}
        {:else if hook.name && webhooks}
          {t("designer.hook.unknown")}
        {/if}
      </p>
      <div class="space-y-1">
        <span id={`webhook-${i}-events`} class="block">
          {t("designer.hook.events")}
        </span>
        <MultiSelect
          labels={selectLabels()}
          id={`webhook-${i}-events-select`}
          aria-labelledby={`webhook-${i}-events`}
          placeholder={t("designer.hook.chooseEvents")}
          portal={{ active: true }}
          {options}
          group_select_all
          select_all_option
          value={tokensOf(hook.events ?? "").map((token) => ({
            label: labelOf(token),
            value: token,
          }))}
          on_add={({ option: { value } }) =>
            change(i, { events: toggleToken(hook.events ?? "", value, true) })}
          on_remove={({ option: { value } }) =>
            change(i, { events: toggleToken(hook.events ?? "", value, false) })}
          on_select_all={({ options: added }) =>
            change(i, {
              events: [
                ...new Set(added.map((o) => eventOf(tokenOf(o)))),
              ].reduce(
                (events, event) => toggleToken(events, event, true),
                hook.events ?? "",
              ),
            })}
          on_remove_all={({ options: removed }) => {
            const gone = removed.map(tokenOf);
            change(i, {
              events: tokensOf(hook.events ?? "")
                .filter((token) => !gone.includes(token))
                .join(" "),
            });
          }}
        />
      </div>
      <button
        type="button"
        class={button}
        aria-label={t("designer.hook.remove", { name: hook.name ?? i + 1 })}
        onclick={() => onChange(hooks.filter((_, j) => j !== i))}
      >
        {t("common.remove")}
      </button>
    </div>
  {/each}
  <button type="button" class={button} onclick={() => onChange([...hooks, {}])}>
    {t("designer.hook.add")}
  </button>
</fieldset>
