<script lang="ts">
  import { t } from "$lib/ui.svelte";

  let {
    message,
    projects,
    onRetry,
    onOpen,
    onOpenAnother,
    onNew,
  }: {
    /** What went wrong, in her language where Pensieve knows it. */
    message: string;
    /** The projects she can open instead. */
    projects: { path: string; title: string }[];
    onRetry: () => void;
    onOpen: (path: string) => void;
    onOpenAnother: () => void;
    onNew: () => void;
  } = $props();
</script>

<!-- No project opened at the start (ARCH-1): said on Home, with the ways on, and never a page whose words have nowhere to go. -->
<section class="start-trouble" role="alert">
  <h1>{t("startFailedTitle")}</h1>
  <p>{t("startFailedText")}</p>
  <p class="why">{message}</p>
  <div class="actions">
    <button type="button" class="primary" onclick={onRetry}>{t("tryAgain")}</button>
    <button type="button" onclick={onOpenAnother}>{t("open")}</button>
    <button type="button" onclick={onNew}>{t("newProjectTitle")}</button>
  </div>
  {#if projects.length > 0}
    <h2>{t("startFailedProjects")}</h2>
    <ul>
      {#each projects as project (project.path)}
        <li><button type="button" title={project.path} onclick={() => onOpen(project.path)}>{project.title}</button></li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .start-trouble {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: min(34rem, calc(100% - 48px));
    margin: 4rem auto 2rem;
    color: var(--pv-text);
  }

  h1 {
    margin: 0;
    font-size: 1.6rem;
    line-height: 1.2;
  }

  h2 {
    margin: 12px 0 0;
    font-size: var(--pv-text-base);
  }

  p {
    margin: 0;
    font-size: var(--pv-text-base);
    line-height: 1.5;
  }

  .why {
    color: var(--pv-text-muted);
    font-size: var(--pv-text-md);
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  button {
    min-height: 32px;
    padding: 0 14px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-sm);
    background: var(--pv-field);
    color: var(--pv-text);
    font-size: var(--pv-text-base);
  }

  button.primary {
    border-color: transparent;
    background: var(--pv-accent-solid);
    color: var(--pv-on-accent);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li button {
    width: 100%;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
