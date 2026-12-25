<script lang="ts">
  import { onMount } from "svelte";
  import { MultiSelect } from "svelte-widgets";
  import { listAllWebhooks } from "#lib/api/endpoints";
  import type { WebhookView } from "#lib/api/types";
  import { t } from "#lib/i18n/i18n.svelte";
  import { selectLabels } from "#lib/select-labels";
  import { usableBy } from "#lib/webhooks";
  import type { Values } from "./extensions";
  import {
    addStep,
    EVENTS,
    EVERY_STEP,
    stepsOf,
    withSteps,
  } from "./webhook-events";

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
  const setSteps = (index: number, event: string, chosen: string[]) =>
    change(index, {
      events: withSteps(hooks[index].events ?? "", event, chosen),
    });

  function stepLabel(id: string): string {
    if (id === EVERY_STEP) return t("designer.hook.everyStep");
    const step = steps.find((s) => s.id === id);
    return step ? step.name || id : t("designer.hook.missingStep", { id });
  }
  const option = (id: string) => ({ label: stepLabel(id), value: id });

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
      <fieldset class="space-y-2">
        <legend class="mb-1">{t("designer.hook.events")}</legend>
        {#each EVENTS as event (event.name)}
          {const received = $derived(stepsOf(hook.events ?? "", event.name))}
          <div>
            <label class="flex min-h-11 items-start gap-2 py-1">
              <input
                type="checkbox"
                class="mt-1"
                aria-label={event.name}
                aria-describedby={`webhook-${i}-${event.name}`}
                checked={received.length > 0}
                onchange={(e) =>
                  setSteps(
                    i,
                    event.name,
                    e.currentTarget.checked ? [EVERY_STEP] : [],
                  )}
              />
              <span>
                {event.name}
                <span
                  id={`webhook-${i}-${event.name}`}
                  class="block text-muted"
                >
                  {t(event.description)}
                </span>
              </span>
            </label>
            {#if event.step && received.length > 0}
              <div class="mb-2 ml-6">
                <MultiSelect
                  labels={selectLabels()}
                  id={`webhook-${i}-${event.name}-steps`}
                  aria-label={t("designer.hook.stepsOf", {
                    event: event.name,
                    number: i + 1,
                  })}
                  placeholder={t("designer.hook.chooseSteps")}
                  options={[EVERY_STEP, ...steps.map((s) => s.id)]
                    .filter((id) => !received.includes(id))
                    .map(option)}
                  value={received.map(option)}
                  on_add={({ option: { value } }) =>
                    setSteps(i, event.name, addStep(received, value))}
                  on_remove={({ option: { value } }) =>
                    setSteps(
                      i,
                      event.name,
                      received.filter((id) => id !== value),
                    )}
                  on_remove_all={() => setSteps(i, event.name, [])}
                />
              </div>
            {/if}
          </div>
        {/each}
      </fieldset>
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
