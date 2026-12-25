<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { page } from "$app/state";
  import { AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getMe } from "#lib/api/endpoints";
  import type { MessageKey } from "#lib/i18n/en";
  import { t } from "#lib/i18n/i18n.svelte";
  import { showToast } from "#lib/toast.svelte";

  let { children }: { children: Snippet } = $props();
  let isAdmin = $state<boolean | null>(null);

  const tabs: { href: string; labelKey: MessageKey }[] = [
    { href: "/admin/users", labelKey: "admin.tabUsers" },
    { href: "/admin/definitions", labelKey: "admin.tabDefinitions" },
    { href: "/admin/runs", labelKey: "admin.tabRuns" },
  ];

  onMount(async () => {
    try {
      isAdmin = (await getMe()).is_admin;
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      showToast(t("common.accessCheck"), "error");
    }
  });
</script>

<svelte:head>
  <title
    >{t(
      tabs.find((x) => page.url.pathname.startsWith(x.href))?.labelKey ??
        "admin.title",
    )} · Werkbank</title
  >
</svelte:head>

<h1 class="mb-6 text-xl font-semibold">{t("admin.title")}</h1>

{#if isAdmin === false}
  <p class="text-muted">{t("admin.onlyAdmins")}</p>
{:else if isAdmin === true}
  <nav
    aria-label={t("admin.title")}
    class="mb-6 flex flex-wrap gap-x-6 border-b border-border"
  >
    {#each tabs as tab (tab.href)}
      {let current = $derived(page.url.pathname.startsWith(tab.href))}
      <a
        href={tab.href}
        aria-current={current ? "page" : undefined}
        class="-mb-px inline-flex min-h-11 items-center border-b-2 px-1 text-sm {current
          ? 'border-accent font-medium'
          : 'border-transparent text-muted'}"
      >
        {t(tab.labelKey)}
      </a>
    {/each}
  </nav>
  {@render children()}
{/if}
