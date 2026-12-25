import type { CurrentUser } from "#lib/api/types";
import type { MessageKey } from "#lib/i18n/en";
import { canEditDefinitions } from "#lib/definitions";

export interface NavItem {
  labelKey: MessageKey;
  /** Absent for a heading that only groups its children. */
  href?: string;
  children?: NavItem[];
}

/** The side panel's items for this account. Design is for designers and administrators; Admin for administrators. */
export function navItems(user: CurrentUser): NavItem[] {
  return [
    { labelKey: "dashboard.title", href: "/" },
    { labelKey: "nav.runs", href: "/runs" },
    ...(canEditDefinitions(user)
      ? [
          {
            labelKey: "nav.design",
            children: [
              { labelKey: "nav.processes", href: "/definitions" },
              { labelKey: "nav.webhooks", href: "/webhooks" },
            ],
          } satisfies NavItem,
        ]
      : []),
    ...(user.is_admin
      ? [{ labelKey: "nav.admin", href: "/admin" } satisfies NavItem]
      : []),
    ...(user.has_local_password
      ? [
          {
            labelKey: "nav.password",
            href: "/account/password",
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
