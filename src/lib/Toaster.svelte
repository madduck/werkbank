<script lang="ts">
  import { flip } from "svelte/animate";
  import { fade, type TransitionConfig } from "svelte/transition";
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

  /** Zero when the user asks for less motion. */
  const pace = (ms: number) =>
    matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;

  /** Flies in from above, stops abruptly, then rattles briefly. Progress 0.4 is the stop. */
  function arrive(_node: Element): TransitionConfig {
    return {
      duration: pace(900),
      css: (p) => {
        const q = Math.max(0, (p - 0.4) / 0.6);
        const y =
          p < 0.4
            ? -120 * (1 - p / 0.4)
            : 6 * Math.exp(-4 * q) * Math.sin(q * 6 * Math.PI);
        return `transform: translateY(${y}px); opacity: ${Math.min(1, p * 3)}`;
      },
    };
  }

  /** A toast that timed out falls off the bottom. One dismissed by hand only fades. */
  function leave(
    node: Element,
    { expired }: { expired?: boolean },
  ): TransitionConfig {
    if (!expired) return fade(node, { duration: pace(150) });
    // Pin the current top: once absolute, the toast would otherwise fall back to the container's top.
    const box = (el: Element) => el.getBoundingClientRect().top;
    const top = box(node) - box(node.parentElement!);
    const tilt = Math.random() * 30 - 15;
    return {
      duration: pace(700),
      // Outros run t from 1 to 0, so p runs 0 to 1. The toast tilts first, then falls with gravity.
      // translateY comes first: a later rotate would tilt the fall path too.
      css: (s) => {
        const p = 1 - s;
        const f = Math.max(0, (p - 0.3) / 0.7);
        return `top: ${top}px; transform: translateY(${f * f * 120}vh) rotate(${tilt * Math.min(1, p / 0.3)}deg)`;
      },
    };
  }
</script>

<div
  class="pointer-events-none fixed inset-x-4 top-16 z-50 flex flex-col-reverse items-stretch gap-2 sm:inset-x-auto sm:right-4 sm:max-w-sm"
>
  {#each toasts as toast (toast.id)}
    <!-- right-0: Svelte makes a leaving toast absolute, and this keeps it at its right edge. -->
    <div
      in:arrive
      out:leave={{ expired: toast.expired }}
      animate:flip={{ duration: pace(250) }}
      role={toast.kind === "error" ? "alert" : "status"}
      onpointerenter={() => pauseToast(toast.id)}
      onpointerleave={(e) => resume(e, toast)}
      onfocusin={() => pauseToast(toast.id)}
      onfocusout={(e) => resume(e, toast)}
      class="pointer-events-auto right-0 flex items-start justify-between gap-3 rounded-md border-2 bg-toast px-3 py-2 text-fg shadow-lg {border[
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
