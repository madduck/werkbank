<script lang="ts">
  import { t } from "#lib/i18n/i18n.svelte";
  import {
    dismissToast,
    pauseToast,
    resumeToast,
    toasts,
    type Toast,
  } from "./toast.svelte";

  /** Resumes only when neither the pointer nor the focus is still on the toast. */
  function resume(e: Event, toast: Toast) {
    const el = e.currentTarget as HTMLElement;
    if (!el.matches(":hover") && !el.contains(document.activeElement))
      resumeToast(toast.id);
  }

  const border = {
    status: "border-border",
    warning: "border-accent",
    error: "border-danger",
  } as const;
</script>

<div
  class="pointer-events-none fixed inset-x-4 top-16 z-50 flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-4 sm:max-w-sm"
>
  {#each toasts as toast (toast.id)}
    <div
      role={toast.kind === "error" ? "alert" : "status"}
      onpointerenter={() => pauseToast(toast.id)}
      onpointerleave={(e) => resume(e, toast)}
      onfocusin={() => pauseToast(toast.id)}
      onfocusout={(e) => resume(e, toast)}
      class="pointer-events-auto flex items-start justify-between gap-3 rounded-md border-2 bg-toast px-3 py-2 text-fg shadow-lg {border[
        toast.kind
      ]}"
    >
      <p class="py-2">{toast.message}</p>
      <button
        type="button"
        onclick={() => dismissToast(toast.id)}
        aria-label={t("toast.dismiss")}
        class="min-h-11 min-w-11 text-lg leading-none text-fg"
      >
        ×
      </button>
    </div>
  {/each}
</div>
