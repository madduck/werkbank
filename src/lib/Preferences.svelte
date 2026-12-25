<script lang="ts">
  import { avatarColour, initials } from "#lib/avatar";
  import LocaleSwitcher from "#lib/i18n/LocaleSwitcher.svelte";
  import { t } from "#lib/i18n/i18n.svelte";
  import { startableNav } from "#lib/nav/startable-nav.svelte";
  import { chooseStartableNav } from "#lib/synced-settings";
  import ThemeSwitcher from "#lib/theme/ThemeSwitcher.svelte";
  import ToastDuration from "#lib/ToastDuration.svelte";

  /** The signed-in user's name, which labels the menu. Null on the sign-in page. */
  let {
    name,
    onSignOut,
    canChangePassword = false,
  }: {
    name: string | null;
    onSignOut?: () => void;
    canChangePassword?: boolean;
  } = $props();
  let menu: HTMLDetailsElement | undefined;

  // A native <details> stays open on outside clicks, so close it here.
  function closeIfOutside(e: PointerEvent) {
    if (menu?.open && !menu.contains(e.target as Node)) menu.open = false;
  }
</script>

<svelte:window onpointerdown={closeIfOutside} />

<details bind:this={menu} class="relative">
  <summary
    class="inline-flex min-h-11 cursor-pointer items-center text-sm {name
      ? ''
      : 'underline underline-offset-2'}"
  >
    {#if name}
      <span
        class="grid size-9 place-items-center rounded-full text-sm font-semibold text-white"
        style:background-color={avatarColour(name)}
        title={name}
        aria-hidden="true"
      >
        {initials(name)}
      </span>
      <span class="sr-only">{name}</span>
    {:else}
      {t("settings.menu")}
    {/if}
  </summary>
  <div
    class="absolute right-0 z-40 mt-1 grid w-64 gap-3 rounded-md border border-border bg-surface p-3 shadow-lg"
  >
    <div class="grid gap-1 text-sm">
      <span>{t("settings.language")}</span>
      <LocaleSwitcher />
    </div>
    <div class="grid gap-1 text-sm">
      <span>{t("settings.theme")}</span>
      <ThemeSwitcher />
    </div>
    <div class="grid gap-1 text-sm">
      <span>{t("settings.toastDuration")}</span>
      <ToastDuration />
    </div>
    {#if name}
      <label class="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={startableNav.show}
          onchange={(e) => chooseStartableNav(e.currentTarget.checked)}
        />
        <span>{t("settings.startableNav")}</span>
      </label>
    {/if}
    {#if canChangePassword}
      <a
        href="/account/password"
        class="inline-flex min-h-11 items-center justify-self-start text-sm underline underline-offset-2"
      >
        {t("nav.password")}
      </a>
    {/if}
    {#if onSignOut}
      <button
        type="button"
        onclick={onSignOut}
        class="inline-flex min-h-11 items-center justify-self-start text-sm underline underline-offset-2"
      >
        {t("nav.signOut")}
      </button>
    {/if}
  </div>
</details>
