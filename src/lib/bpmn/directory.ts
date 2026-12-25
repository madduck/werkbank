import type {
  Directory,
  DirectoryGroup,
  DirectoryPerson,
} from "#lib/api/types";
import { t } from "#lib/i18n/i18n.svelte";
import type { Participant, Values } from "./extensions";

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
  const people = directory.people.map((p): Choice => ({
    label:
      p.provider === LOCAL
        ? `${p.display_name} (${p.subject})`
        : `${p.display_name} (OIDC)`,
    kind: "person",
    ref: p.subject,
    provider: p.provider,
  }));
  const groups = directory.groups.map((g): Choice => ({
    label: t("designer.groupChoice", { name: g.name }),
    kind: "group",
    ref: g.name,
    provider: "",
  }));
  return [...people, ...groups];
}

/** The choice that a participant's stored reference names, if the list has it. */
export function choiceOf(
  participant: { person?: string; provider?: string; group?: string },
  choices: Choice[],
): Choice | undefined {
  return choices.find((c) =>
    c.kind === "group"
      ? participant.group === c.ref
      : participant.person === c.ref &&
        (participant.provider ?? LOCAL) === c.provider,
  );
}

/** The first group, in directory order, that has this person as a member. */
export function firstGroupOf(
  choice: Choice,
  groups: DirectoryGroup[],
): string | undefined {
  const key = memberKey(refOf(choice));
  return groups.find((g) =>
    g.members.some((m) => memberKey(memberOf(m)) === key),
  )?.name;
}

export type ParticipantKind = "person" | "group" | "people";

/** The kind from the shape alone: a person or group attribute, else a people list. Members do not count. */
export function kindOf(participant: Participant): ParticipantKind {
  if (participant.person !== undefined) return "person";
  if (participant.group !== undefined) return "group";
  return "people";
}

/** The participant attributes that name a choice. Local people need no provider. */
export function refOf(choice: Choice): Values {
  if (choice.kind === "group") return { group: choice.ref };
  return personRef(choice.ref, choice.provider);
}

const personRef = (subject: string, provider: string): Values =>
  provider === LOCAL
    ? { person: subject }
    : { person: subject, provider: provider };

/** A person as a member of a people list. */
export const memberOf = (person: DirectoryPerson): Values =>
  personRef(person.subject, person.provider);

/** Identifies a member. Attribute order differs between files, so the key is fixed. */
export const memberKey = (member: Values): string =>
  JSON.stringify([member.provider ?? LOCAL, member.person]);

/** The members plus those of `added` that are not listed yet, in order. */
export function addMembers(members: Values[], added: Values[]): Values[] {
  const keys = new Set(members.map(memberKey));
  const result = [...members];
  for (const member of added) {
    if (keys.has(memberKey(member))) continue;
    keys.add(memberKey(member));
    result.push(member);
  }
  return result;
}

/** The label of a member: its person's choice, else the person's subject, else a fixed text for a member that names no person. */
export function labelOf(member: Values, people: Choice[]): string {
  return (
    people.find((c) => memberKey(refOf(c)) === memberKey(member))?.label ??
    member.person ??
    t("designer.unnamedPerson")
  );
}
