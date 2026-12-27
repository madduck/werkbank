import type { Tally } from "./api/types";
import { t } from "./i18n/i18n.svelte";

/** How a vote stands, such as “2 of 3 needed approvals · 1 abstained”. */
export function tallyText(tally: Tally): string {
  return [
    t("run.tally.approvals", { count: tally.approvals, needed: tally.needed }),
    tally.blocks ? t("run.tally.blocks", { count: tally.blocks }) : "",
    tally.abstentions
      ? t("run.tally.abstentions", { count: tally.abstentions })
      : "",
    tally.waiting ? t("run.tally.waiting", { count: tally.waiting }) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** What happens if the vote is closed now. */
export function closingText(tally: Tally): string {
  const result = tally.blocks
    ? t("run.close.blocked")
    : tally.approvals >= tally.needed
      ? t("run.close.approved")
      : t("run.close.short", {
          count: tally.approvals,
          needed: tally.needed,
        });
  return tally.waiting
    ? `${result} ${t("run.close.waiting", { count: tally.waiting })}`
    : result;
}
