import type { CurrentUser } from "#lib/api/types";
import type { MessageKey } from "#lib/i18n/en";
import { canEditDefinitions } from "#lib/definitions";
import type { IconName } from "./NavIcon.svelte";

export interface NavItem {
  labelKey: MessageKey;
  icon: IconName;
  /** Absent for a heading that only groups its children. */
  href?: string;
  children?: NavItem[];
}

/** The side panel's items for this account. Design is for designers and administrators; Admin for administrators. */
export function navItems(user: CurrentUser): NavItem[] {
  return [
    { labelKey: "dashboard.title", icon: "home", href: "/" },
    { labelKey: "nav.runs", icon: "play", href: "/runs" },
    ...(canEditDefinitions(user)
      ? [
          {
            labelKey: "nav.design",
            icon: "layers",
            children: [
              {
                labelKey: "nav.processes",
                icon: "workflow",
                href: "/definitions",
              },
              { labelKey: "nav.webhooks", icon: "link", href: "/webhooks" },
            ],
          } satisfies NavItem,
        ]
      : []),
    ...(user.is_admin
      ? [
          {
            labelKey: "nav.admin",
            icon: "shield",
            href: "/admin",
          } satisfies NavItem,
        ]
      : []),
  ];
}

/** Whether the path is the item's page or a page inside it. "/" matches only itself. */
export function isCurrent(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
