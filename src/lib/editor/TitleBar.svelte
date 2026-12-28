<script lang="ts">
  import { t } from "$lib/ui.svelte";
  import BrandMark from "./BrandMark.svelte";
  import Icon from "./Icon.svelte";
  import WindowControls from "./WindowControls.svelte";
  import UpdatePill, { type UpdateOffer } from "./UpdatePill.svelte";

  type ViewId = "write" | "notes" | "ideas" | "todos" | "outline" | "book" | "home" | "settings";

  let {
    project = "",
    view,
    saveLabel,
    saveState = "saved",
    language = "EN",
    error = "",
    onView,
    onLanguage,
    onHome,
    onSettings,
    settingsOpen = false,
    appearance = "daylight",
    update = null,
    onUpdate = () => undefined,
  }: {
    project?: string;
    view: ViewId;
    saveLabel: string;
    saveState?: "saved" | "saving" | "unsaved" | "error";
    language?: string;
    error?: string;
    onView: (view: ViewId) => void;
    onLanguage: () => void;
    onHome: () => void;
    onSettings: () => void;
    settingsOpen?: boolean;
    appearance?: "daylight" | "dusk" | "forest" | "candlelit" | "moonlit";
    /** A newer Pensieve to install, when there is one. */
    update?: UpdateOffer | null;
    onUpdate?: () => void;
  } = $props();

  // Four tabs, as designed (WIN-2). To-dos open from the Notes / To-dos switch, so Notes stays lit there.
  const tabs = $derived([
    { id: "write" as const, label: t("write") },
    { id: "outline" as const, label: t("outline") },
    { id: "book" as const, label: t("book") },
    { id: "notes" as const, label: t("notes") },
    // Ideas (owner, 13 October): every idea as a card, this project's or every project's.
    { id: "ideas" as const, label: t("groupIdeas") },
  ]);
  const current = $derived(view === "todos" ? "notes" : view);
</script>

<!-- The only window bar (WIN-1): drag it to move the window, double-click it to maximise. -->
<header class="titlebar" data-tauri-drag-region="deep">
  <button type="button" class="mark" title={t("home")} aria-label={t("home")} onclick={onHome}>
    <!-- Still here: the page she types on has nothing moving beside it. -->
    <BrandMark {appearance} size={24} />
  </button>
  <span class="project" title={project || t("untitled")}>{project || t("untitled")}</span>
  <div class="tabs" role="tablist" aria-label={t("views")}>
    {#each tabs as tab (tab.id)}
      <button
        type="button"
        role="tab"
        aria-selected={current === tab.id}
        class:active={current === tab.id}
        onclick={() => onView(tab.id)}
      >
        {tab.label}
      </button>
    {/each}
  </div>
  {#if update}
    <UpdatePill offer={update} {onUpdate} />
  {/if}
  {#if error}
    <span class="error" role="alert" title={error}>{error}</span>
  {/if}
  <p class="save" class:quiet={saveState === "saving" || saveState === "unsaved"} class:problem={saveState === "error"} title={error || undefined}>
    {#if saveState === "saved"}
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 8.2 6.4 11 12.5 4.8" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    {/if}
    {saveLabel}
  </p>
  <button type="button" class="lang" title={t("languageHint")} onclick={onLanguage}>{language}</button>
  <button type="button" class="gear" title={t("settings")} aria-label={t("settings")} aria-pressed={settingsOpen} onclick={onSettings}>
    <Icon name="sliders" />
  </button>
  <WindowControls />
</header>

<style>
  .titlebar {
    display: flex;
    align-items: center;
    gap: 14px;
    height: var(--pv-titlebar-h);
    padding: 0 16px;
    flex: none;
    border-bottom: 1px solid var(--pv-line);
    background: var(--pv-chrome);
    color: var(--pv-text);
    font-size: var(--pv-text-md);
  }

  /* The window buttons sit flush with the right edge. */
  .titlebar :global(.controls) {
    margin-right: -16px;
  }

  .mark {
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: var(--pv-radius-xs);
    background: transparent;
    padding: 0;
  }

  /*
   * Short of room, the project's name and why it isn't saved are cut short before the offer of a new version is.
   * Whether it is saved stays whole, with why it isn't in its title, and the window buttons never leave the window
   * (IMP-117).
   */
  .project,
  .error {
    flex: 0 100000 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .project {
    color: var(--pv-text-muted);
    max-width: 12rem;
  }

  .tabs {
    display: flex;
    gap: 20px;
    height: 100%;
    margin: 0 auto;
  }

  .tabs button {
    border: 0;
    background: transparent;
    height: 100%;
    padding: 0;
    font-size: var(--pv-text-md);
    font-weight: 400;
    color: var(--pv-text-subtle);
    box-shadow: none;
  }

  .tabs button:hover {
    color: var(--pv-text);
  }

  .tabs button.active {
    color: var(--pv-text);
    font-weight: 600;
    box-shadow: inset 0 -2px var(--pv-accent);
  }

  .save {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex: none;
    margin: 0;
    color: var(--pv-success);
    font-size: var(--pv-text-sm);
    white-space: nowrap;
  }

  .save.quiet {
    color: var(--pv-text-faint);
  }

  .save.problem,
  .error {
    color: var(--pv-danger);
  }

  .error {
    max-width: 16rem;
    font-size: var(--pv-text-sm);
  }

  .save svg,
  .gear :global(svg) {
    width: 14px;
    height: 14px;
    display: block;
  }

  .lang {
    border: 1px solid var(--pv-line-strong);
    background: transparent;
    color: var(--pv-text-subtle);
    border-radius: var(--pv-radius-xs);
    padding: 1px 5px;
    font-size: var(--pv-text-xs);
    font-weight: 600;
    line-height: 1.3;
  }

  .lang:hover,
  .gear:hover {
    background: var(--pv-selected);
  }

  .lang:active,
  .gear:active {
    background: var(--pv-pressed);
  }

  .gear {
    display: flex;
    border: 0;
    background: transparent;
    color: var(--pv-text-muted);
    border-radius: var(--pv-radius-xs);
    padding: 3px;
  }

  .gear[aria-pressed="true"] {
    color: var(--pv-text);
    background: var(--pv-selected);
  }
</style>
