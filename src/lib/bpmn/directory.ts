import type { Directory } from "#lib/api/types";
import type { Values } from "./extensions";

const LOCAL = "local";

/** One choice for a participant: a group, or a person on one sign-in provider. */
export interface Choice {
  /** The text the list shows and the input takes. */
  label: string;
  kind: "group" | "person";
  /** The group name, or the person's subject. */
  ref: string;
  /** A person's sign-in provider. Empty for a group. */
  provider: string;
}

/** Every choice: people first, then groups. A deployment has one OIDC provider, so "OIDC" names it. */
export function choicesFor(directory: Directory): Choice[] {
  const seen = new Map<string, number>();
  // Two OIDC accounts with one display name get a number, so each label picks one choice.
  const unique = (label: string): string => {
    const count = (seen.get(label) ?? 0) + 1;
    seen.set(label, count);
    return count === 1 ? label : `${label} ${count}`;
  };
  const people = directory.people.map((p): Choice => ({
    label: unique(
      p.provider === LOCAL
        ? `${p.display_name} (${p.subject})`
        : `${p.display_name} (OIDC)`,
    ),
    kind: "person",
    ref: p.subject,
    provider: p.provider,
  }));
  const groups = directory.groups.map((g): Choice => ({
    label: `Group: ${g.name}`,
    kind: "group",
    ref: g.name,
    provider: "",
  }));
  return [...people, ...groups];
}

/** The choice that a participant's stored reference names, if the list has it. */
export function choiceOf(
  participant: Values,
  choices: Choice[],
): Choice | undefined {
  return choices.find((c) =>
    c.kind === "group"
      ? participant.group === c.ref
      : participant.person === c.ref &&
        (participant.provider ?? LOCAL) === c.provider,
  );
}

/** The participant attributes that name a choice. Local people need no provider. */
export function refOf(choice: Choice): Values {
  if (choice.kind === "group") return { group: choice.ref };
  return choice.provider === LOCAL
    ? { person: choice.ref }
    : { person: choice.ref, provider: choice.provider };
}
