<script lang="ts">
  import { blankValue, keepsStored, type DraftValue } from "#lib/webhooks";

  let {
    items = $bindable(),
    title,
    singular,
    moved,
  }: {
    items: DraftValue[];
    title: string;
    /** Names one item in button and field labels. */
    singular: string;
    /** The address has another host, so stored secrets must be entered again. */
    moved: boolean;
  } = $props();

  const control =
    "min-h-11 w-full rounded-md border border-border bg-surface px-3 text-fg";
</script>

<fieldset class="space-y-3">
  <legend class="mb-1 text-sm font-medium">{title}</legend>
  {#each items as item, i (item)}
    {const keeps = $derived(keepsStored(item, moved))}
    <div
      class="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
      role="group"
      aria-label={`${singular} ${i + 1}`}
    >
      <label class="text-sm">
        Name
        <input
          class={control}
          bind:value={item.name}
          required
          maxlength="128"
          autocomplete="off"
        />
      </label>
      <label class="text-sm">
        Value
        <input
          class={control}
          type={item.secret ? "password" : "text"}
          bind:value={item.value}
          required={!keeps}
          maxlength="4096"
          placeholder={keeps ? "Stored. Type to replace it." : ""}
          autocomplete="off"
        />
      </label>
      <label class="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" bind:checked={item.secret} />
        Secret
      </label>
      <button
        type="button"
        class="min-h-11 rounded-md border border-border px-3 text-sm"
        aria-label={`Remove ${singular.toLowerCase()} ${item.name || i + 1}`}
        onclick={() => (items = items.filter((other) => other !== item))}
      >
        Remove
      </button>
    </div>
  {/each}
  <button
    type="button"
    class="min-h-11 rounded-md border border-border px-3 text-sm"
    onclick={() => (items = [...items, blankValue()])}
  >
    Add {singular.toLowerCase()}
  </button>
</fieldset>
