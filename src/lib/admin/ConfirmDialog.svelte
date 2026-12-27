<script lang="ts">
  import { t } from "#lib/i18n/i18n.svelte";

  /** A destructive step waiting for confirmation. `run` returns true when it succeeded. */
  export interface Pending {
    title: string;
    message: string;
    confirmLabel: string;
    /** When set, the user must type a reason, which `run` receives. */
    reasonLabel?: string;
    /** The reason may be left empty. */
    reasonOptional?: boolean;
    /** Returns why a typed reason cannot be sent, or null when it can. */
    checkReason?: (reason: string) => string | null;
    run: (reason: string) => Promise<boolean>;
  }

  let { pending = $bindable(null) }: { pending: Pending | null } = $props();

  let dialog = $state<HTMLDialogElement | null>(null);
  let reason = $state("");
  let busy = $state(false);
  let problem = $derived(
    pending?.checkReason && reason ? pending.checkReason(reason.trim()) : null,
  );

  $effect(() => {
    if (!dialog) return;
    if (pending && !dialog.open) {
      reason = "";
      dialog.showModal();
    } else if (!pending && dialog.open) {
      dialog.close();
    }
  });

  async function confirm(event: SubmitEvent) {
    event.preventDefault();
    if (!pending) return;
    busy = true;
    try {
      if (await pending.run(reason.trim())) pending = null;
    } finally {
      busy = false;
    }
  }
</script>

<dialog
  bind:this={dialog}
  onclose={() => {
    // The event comes late. By then the next question can be open already.
    if (!dialog?.open) pending = null;
  }}
  aria-labelledby="confirm-title"
  class="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-lg border border-border bg-surface p-0 text-fg backdrop:bg-black/50"
>
  {#if pending}
    <form onsubmit={confirm} class="space-y-4 p-5">
      <h2 id="confirm-title" class="text-lg font-semibold">{pending.title}</h2>
      <p class="text-sm">{pending.message}</p>
      {#if pending.reasonLabel}
        <label class="block space-y-1 text-sm">
          <span class="font-medium">{pending.reasonLabel}</span>
          <textarea
            bind:value={reason}
            required={!pending.reasonOptional}
            maxlength="1024"
            rows="3"
            disabled={busy}
            aria-describedby={problem ? "confirm-reason-error" : undefined}
            class="w-full rounded-md border border-control bg-surface px-3 py-2 text-fg"
          ></textarea>
        </label>
        {#if problem}
          <p id="confirm-reason-error" role="alert" class="text-sm text-danger">
            {problem}
          </p>
        {/if}
      {/if}
      <div class="flex justify-end gap-3">
        <button
          type="button"
          disabled={busy}
          onclick={() => (pending = null)}
          class="min-h-11 rounded-md border border-control px-4 disabled:opacity-50"
        >
          {t("common.cancel")}
        </button>
        <button
          type="submit"
          disabled={busy ||
            !!problem ||
            (!!pending.reasonLabel &&
              !pending.reasonOptional &&
              !reason.trim())}
          class="min-h-11 rounded-md bg-accent px-4 font-medium text-surface disabled:opacity-50"
        >
          {busy ? t("common.working") : pending.confirmLabel}
        </button>
      </div>
    </form>
  {/if}
</dialog>
