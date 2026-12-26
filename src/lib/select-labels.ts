import { t } from "#lib/i18n/i18n.svelte";

/** The texts of the MultiSelect of svelte-widgets that Werkbank can show, in the current language. */
export const selectLabels = () => ({
  selected_options: t("select.selected_options"),
  options: t("select.options"),
  no_matches: t("select.no_matches"),
  duplicate_option: t("select.duplicate_option"),
  input_disabled: t("select.input_disabled"),
  remove_all: t("select.remove_all"),
  group_select_all: t("select.group_select_all"),
  group_deselect_all: t("select.group_deselect_all"),
  select_all: t("select.group_select_all"),
  deselect_all: t("select.group_deselect_all"),
  remove_option: (name: string | number) => t("select.remove_option", { name }),
  group: (name: string | number) => t("select.group", { name }),
  option_selected: (name: string | number) =>
    t("select.option_selected", { name }),
  option_removed: (name: string | number) =>
    t("select.option_removed", { name }),
  options_selected: (count: number) => t("select.options_selected", { count }),
  options_removed: (count: number) => t("select.options_removed", { count }),
  options_available: (count: number) =>
    t("select.options_available", { count }),
});
