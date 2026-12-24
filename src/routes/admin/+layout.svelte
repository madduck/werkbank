<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { page } from '$app/state';
  import { AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { getMe } from '#lib/api/endpoints';

  let { children }: { children: Snippet } = $props();
  let isAdmin = $state<boolean | null>(null);
  let checkFailed = $state(false);

  const tabs = [
    { href: '/admin/users', label: 'Users & Groups' },
    { href: '/admin/definitions', label: 'Definitions' },
    { href: '/admin/runs', label: 'Runs' }
  ];

  onMount(async () => {
    try {
      isAdmin = (await getMe()).is_admin;
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      checkFailed = true;
    }
  });
</script>

<h1 class="mb-6 text-xl font-semibold">Administration</h1>

{#if checkFailed}
  <p role="alert" class="text-danger">Could not check your access. Try again shortly.</p>
{:else if isAdmin === false}
  <p class="text-muted">Administrators only.</p>
{:else if isAdmin === true}
  <nav aria-label="Administration" class="mb-6 flex flex-wrap gap-x-6 border-b border-border">
    {#each tabs as tab (tab.href)}
      {@const current = page.url.pathname.startsWith(tab.href)}
      <a
        href={tab.href}
        aria-current={current ? 'page' : undefined}
        class="-mb-px inline-flex min-h-11 items-center border-b-2 px-1 text-sm {current
          ? 'border-accent font-medium'
          : 'border-transparent text-muted'}"
      >
        {tab.label}
      </a>
    {/each}
  </nav>
  {@render children()}
{/if}
