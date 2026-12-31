<script lang="ts">
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { archiveRun, cancelRun } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import type { RunView } from "#lib/api/types";
  import ConfirmDialog, { type Pending } from "#lib/admin/ConfirmDialog.svelte";
  import { checkReason, runAction } from "#lib/admin/run-actions";
  import { t } from "#lib/i18n/i18n.svelte";
  import { showToast } from "#lib/toast.svelte";

  /** What only administrators can do with a run: cancel it, and then archive it. */
  let { run, onChanged }: { run: RunView; onChanged: () => Promise<void> } =
    $props();

  let pending = $state<Pending | null>(null);
  let cancelAttempt: Attempt | null = null;
  let archiveAttempt: Attempt | null = null;

  /** Opens the confirmation for cancelling the run. The reason is required (ADR-0087). */
  function confirmCancel() {
    const current = run;
    pending = {
      title: t("adminRun.cancelTitle"),
      message: t("adminRun.cancelMessage"),
      confirmLabel: t("adminRun.cancel"),
      reasonLabel: t("adminRun.cancelReason"),
      checkReason,
      run: (reason) => {
        const attempt = attemptFor(
          cancelAttempt,
          JSON.stringify({ run: current.id, reason }),
        );
        cancelAttempt = attempt;
        return command(
          () => cancelRun(current.id, { reason }, attempt.key),
          t("adminRun.cancelled"),
        );
      },
    };
  }

  /** Opens the confirmation for archiving a cancelled run. Its events are kept (ADR-0087). */
  function confirmArchive() {
    const current = run;
    pending = {
      title: t("adminRun.archiveTitle"),
      message: t("adminRun.archiveMessage"),
      confirmLabel: t("adminRun.archive"),
      run: () => {
        const attempt = attemptFor(archiveAttempt, current.id);
        archiveAttempt = attempt;
        return command(
          () => archiveRun(current.id, attempt.key),
          t("adminRun.archived"),
        );
      },
    };
  }

  /** Sends a cancel or archive command, then reads the run again. The outcome shows as a toast. */
  async function command(
    send: () => Promise<RunView>,
    done: string,
  ): Promise<boolean> {
    try {
      await send();
      showToast(done);
    } catch (e) {
      if (e instanceof AuthRequiredError) {
        redirectToLogin();
        return true;
      }
      showToast(failure(e), "error");
    }
    await onChanged();
    return true;
  }

  function failure(e: unknown): string {
    if (!(e instanceof ApiError)) return t("adminRun.failGeneric");
    if (e.status === 409) {
      if (e.problem === "run_not_running") return t("adminRun.failNotRunning");
      if (e.problem === "run_not_cancelled")
        return t("adminRun.failNotCancelled");
      if (e.problem === "run_already_archived")
        return t("adminRun.failAlreadyArchived");
      return t("adminRun.failConflict");
    }
    if (e.status === 403) return t("adminRun.failForbidden");
    if (e.status === 404) return t("run.notFound");
    if (e.status === 422) return t("adminRun.failRejected");
    return e.message;
  }
</script>

{#if runAction(run.status) === "cancel"}
  <button
    type="button"
    onclick={confirmCancel}
    class="min-h-11 rounded-md border border-control px-4 text-danger"
  >
    {t("adminRun.cancel")}
  </button>
{:else if runAction(run.status) === "archive"}
  <button
    type="button"
    onclick={confirmArchive}
    class="min-h-11 rounded-md border border-control px-4"
  >
    {t("adminRun.archive")}
  </button>
{/if}

<ConfirmDialog bind:pending />
