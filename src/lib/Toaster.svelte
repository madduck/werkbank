<script lang="ts">
  import {
    dismissToast,
    pauseToast,
    resumeToast,
    toasts,
    type Toast,
  } from "./toast.svelte";

  /** Resumes only when neither the pointer nor the focus is still on the toast. */
  function resume(e: Event, t: Toast) {
    const el = e.currentTarget as HTMLElement;
    if (!el.matches(":hover") && !el.contains(document.activeElement))
      resumeToast(t.id);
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
  {#each toasts as t (t.id)}
    <div
      role={t.kind === "error" ? "alert" : "status"}
      onpointerenter={() => pauseToast(t.id)}
      onpointerleave={(e) => resume(e, t)}
      onfocusin={() => pauseToast(t.id)}
      onfocusout={(e) => resume(e, t)}
      class="pointer-events-auto flex items-start justify-between gap-3 rounded-md border-2 bg-toast px-3 py-2 text-fg shadow-lg {border[
        t.kind
      ]}"
    >
      <p class="py-2">{t.message}</p>
      <button
        type="button"
        onclick={() => dismissToast(t.id)}
        aria-label="Dismiss"
        class="min-h-11 min-w-11 text-lg leading-none text-fg"
      >
        ×
      </button>
    </div>
  {/each}
</div>
