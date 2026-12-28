<script lang="ts">
  import type { Restores } from "$lib/save/restores.svelte";
  import type { BackupRow } from "$lib/save/restoreGuide";
  import { agoCapital, locale, plural, t } from "$lib/ui.svelte";

  let {
    restores,
    hasDeleted,
    hasBackupFolder,
    onShowDeleted,
    onEarlierVersions,
  }: {
    restores: Restores;
    /** The open project has writings in its Deleted folder. */
    hasDeleted: boolean;
    hasBackupFolder: boolean;
    /** Settings closes, and the library shows the Deleted folder open. */
    onShowDeleted: () => void;
    /** Settings closes, and Earlier versions opens on the open writing. */
    onEarlierVersions: () => void;
  } = $props();

  const offer = $derived(restores.offer());
  const summary = $derived(restores.summary());
  const extras = $derived((summary?.notes ?? 0) + (summary?.tasks ?? 0));
  // Each step comes into view as it opens: Bring one back, under Copies of deleted writings, opens it from further down.
  let box = $state<HTMLElement | undefined>(undefined);
  $effect(() => {
    if (restores.step !== "closed") box?.scrollIntoView({ block: "nearest" });
  });

  const when = (iso: string) => new Date(iso).toLocaleString(locale(), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

  /** What the restore does to one writing, in words. */
  function change(row: BackupRow): string {
    if (row.now === null) return t("guideNew", { words: plural("words", row.then) });
    if (row.inDeleted) return t("guideInDeleted", { words: plural("words", row.then) });
    if (row.same) return t("guideSame", { words: plural("words", row.then) });
    if (row.now === row.then) return t("guideOtherWords", { words: plural("words", row.then) });
    return t("guideWords", { then: plural("words", row.then), now: plural("words", row.now) });
  }
</script>

<!-- Settings' way back to earlier work (owner, 14 December): it asks what she wants back first, so each kind of
     earlier work is found where it is kept, and a backup is shown, writing by writing, before anything changes. -->
<div class="guide" bind:this={box}>
  {#if restores.step === "what"}
    <div class="offer" role="group" aria-label={t("guideWhat")}>
      <p class="ask">{t("guideWhat")}</p>
      <div class="choice">
        <div>
          <p class="name">{t("guideDeleted")}</p>
          <p class="hint">{hasDeleted ? t("guideDeletedHint") : t("guideDeletedNone")}</p>
        </div>
        {#if hasDeleted}
          <button type="button" onclick={onShowDeleted}>{t("guideOpenDeleted")}</button>
        {/if}
      </div>
      <div class="choice">
        <div>
          <p class="name">{t("guideChapter")}</p>
          <p class="hint">{t("guideChapterHint")}</p>
        </div>
        <button type="button" onclick={onEarlierVersions}>{t("guideOpenVersions")}</button>
      </div>
      <div class="choice">
        <div>
          <p class="name">{t("guideBackup")}</p>
          <p class="hint">{t("guideBackupHint")}</p>
        </div>
        <button type="button" onclick={() => void restores.showBackups()}>{t("guideShowBackups")}</button>
      </div>
      <div class="actions">
        <button type="button" onclick={() => restores.close()}>{t("cancel")}</button>
      </div>
    </div>
  {:else if restores.step === "backups"}
    <div class="offer" role="group" aria-label={t("guideBackup")}>
      {#if !hasBackupFolder}
        <p>{t("guideNoFolder")}</p>
      {:else if restores.backups === null}
        <p class="hint">{t("guideReading")}</p>
      {:else if restores.folderGone}
        <p>{t("backupFolderGone")}</p>
      {:else if restores.backups.length === 0}
        <p>{t("guideNoBackups")}</p>
      {:else}
        <p>{t("guidePickBackup")}</p>
        <ul class="backups">
          {#each restores.backups as entry (entry.path)}
            <li>
              <button type="button" class="backup" onclick={() => void restores.choose(entry)}>
                <span class="date">{when(entry.savedAt)}</span>
                <span class="ago">{agoCapital(entry.savedAt)}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      <div class="actions">
        <button type="button" onclick={() => void restores.pick()}>{t("guideOtherFile")}</button>
        <button type="button" onclick={() => restores.back()}>{t("guideBack")}</button>
        <button type="button" onclick={() => restores.close()}>{t("cancel")}</button>
      </div>
    </div>
  {:else if restores.step === "contents" && offer && summary}
    <div class="offer" role="group" aria-label={t("restoreFromBackupLabel")}>
      <p class="ask">{t("guideFrom", { title: offer.title, date: offer.savedAt })}</p>
      {#if offer.otherBook}
        <p class="hint">{t("otherBookBackup")} {t("guideOtherBook")}</p>
      {/if}
      {#if summary.rows.length > 0}
        <p>{t("guideTick")}</p>
        <ul class="writings">
          {#each summary.rows as row (row.id)}
            <li>
              <label>
                <input type="checkbox" checked={restores.chosen.includes(row.id)} onchange={() => restores.toggle(row.id)} />
                <span class="title">{row.title || t("untitled")}</span>
                <span class="change">{change(row)}</span>
              </label>
            </li>
          {/each}
        </ul>
      {/if}
      {#if extras > 0}
        <p class="hint">{plural("guideExtras", extras)}</p>
      {/if}
      {#if summary.words > 0}
        <p class="hint">{plural("guideDictionary", summary.words)}</p>
      {/if}
      {#if restores.chosen.length > 0}
        <p class="hint">{t("guideUndo")}</p>
      {/if}
      <div class="actions">
        <button
          type="button"
          class="primary"
          disabled={restores.busy || (restores.chosen.length === 0 && extras === 0 && summary.words === 0)}
          onclick={() => void restores.restore()}
        >
          {restores.chosen.length > 0 ? plural("restoreWritings", restores.chosen.length) : extras === 0 && summary.words > 0 ? t("guideRestoreWords") : t("guideRestoreNotes")}
        </button>
        <button type="button" disabled={restores.busy} onclick={() => restores.back()}>{t("guideBack")}</button>
        <button type="button" disabled={restores.busy} onclick={() => restores.close()}>{t("cancel")}</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .guide:empty {
    display: none;
  }

  .offer {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    border: 1px solid var(--pv-line-strong);
    border-left: 3px solid var(--pv-accent);
    border-radius: var(--pv-radius-sm);
    background: var(--pv-field);
  }

  p {
    margin: 0;
    max-width: 62ch;
    line-height: 1.45;
  }

  .ask,
  .name {
    color: var(--pv-text);
    font-weight: 600;
  }

  .hint {
    color: var(--pv-text-subtle);
    font-size: var(--pv-text-md);
  }

  /* One way back: what it is, and the button that goes there. */
  .choice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 8px 0;
    border-top: 1px solid var(--pv-line);
  }

  .choice > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .backups,
  .writings {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
    max-height: 280px;
    overflow: auto;
  }

  .backup {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    width: 100%;
    padding: 7px 10px;
    border: 1px solid transparent;
    border-radius: var(--pv-radius-xs);
    background: transparent;
    color: var(--pv-text);
    text-align: left;
  }

  .backup:hover {
    border-color: var(--pv-line);
    background: var(--pv-selected);
  }

  .ago {
    color: var(--pv-text-subtle);
    font-size: var(--pv-text-sm);
    white-space: nowrap;
  }

  .writings label {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: 8px;
    align-items: baseline;
    padding: 5px 0;
  }

  .writings .title {
    color: var(--pv-text);
    overflow-wrap: anywhere;
  }

  .writings .change {
    grid-column: 2;
    color: var(--pv-text-subtle);
    font-size: var(--pv-text-sm);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  button {
    flex-shrink: 0;
    min-height: 32px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-sm);
    background: var(--pv-field);
    color: var(--pv-text);
    padding: 0 12px;
  }

  button:hover:not(:disabled) {
    background: var(--pv-selected);
  }

  button.primary {
    border-color: transparent;
    background: var(--pv-accent-solid);
    color: var(--pv-on-accent);
  }

  button.primary:hover:not(:disabled) {
    background: var(--pv-accent-solid);
    filter: brightness(1.08);
  }

  button:disabled {
    opacity: 0.55;
  }

  .backup {
    min-height: 0;
  }
</style>
