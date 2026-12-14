<script lang="ts">
  import { onMount } from "svelte";
  import type { Chapter } from "$lib/model";
  import type { Task, TodoState } from "$lib/storage/organize";
  import type { NotesStore } from "$lib/notes.svelte";
  import type { UiKey } from "$lib/i18n";
  import { t } from "$lib/ui.svelte";
  import EmptyState from "./EmptyState.svelte";

  let {
    projectId,
    store,
    chapters = [],
    onShowNotes,
    onSaveError,
  }: {
    projectId: string;
    /** The open project's notes and to-dos, one copy for every view (notes.svelte.ts). */
    store: NotesStore;
    chapters?: Chapter[];
    onShowNotes?: () => void;
    onSaveError?: (message: string) => void;
  } = $props();

  const notes = $derived(store.notes);
  const tasks = $derived(store.tasks);
  let draft = $state("");
  let message = $state("");
  let filter = $state<string>("open");
  let editing = $state<string | null>(null);
  let editTitle = $state("");
  let editChapter = $state("");
  let editNote = $state("");
  // A to-do is deleted only after she said so a second time (owner, 14 December).
  let removeAsked = $state(false);

  const ordered = $derived([...chapters].sort((a, b) => a.position - b.position));
  const columns: { id: TodoState; key: UiKey }[] = [
    { id: "todo", key: "columnTodo" },
    { id: "doing", key: "columnDoing" },
    { id: "done", key: "columnDone" },
  ];

  const cards = $derived.by(() => {
    const fromNotes = notes
      .filter((note) => note.todoState)
      .map((note) => ({
        id: note.id,
        title: note.title,
        state: note.todoState ?? "todo",
        kind: "note" as const,
        chapterId: "",
        noteId: note.id,
        noteTitle: note.title,
      }));
    const fromTasks = tasks.map((task) => ({
      id: task.id,
      title: task.title,
      state: task.todoState,
      kind: "task" as const,
      chapterId: task.chapterId,
      noteId: task.noteId,
      noteTitle: notes.find((note) => note.id === task.noteId)?.title ?? "",
    }));
    return [...fromTasks, ...fromNotes];
  });

  const openCount = $derived(cards.filter((card) => card.state !== "done").length);
  const noteCount = $derived(notes.length);

  function chapterLabel(id: string): string {
    if (!id) return t("wholeProject");
    const index = ordered.findIndex((chapter) => chapter.id === id);
    const chapter = ordered[index];
    return chapter ? `${index + 1} · ${chapter.title}` : t("chapter");
  }

  function visible(card: (typeof cards)[number]): boolean {
    if (filter === "open") return true;
    if (filter === "notes") return card.noteId.length > 0 || card.kind === "note";
    if (filter === "book") return card.chapterId === "" && card.kind === "task";
    return card.chapterId === filter;
  }

  // Read again on the way in, as they may have changed elsewhere since.
  onMount(() => {
    void store.reload();
  });

  function nextState(state: TodoState): TodoState {
    if (state === "todo") return "doing";
    if (state === "doing") return "done";
    return "todo";
  }

  async function cycle(id: string, kind: "note" | "task") {
    const updatedAt = new Date().toISOString();
    try {
      if (kind === "note") {
        const note = store.find(id);
        if (!note?.todoState) return;
        await store.setNote({ ...note, todoState: nextState(note.todoState), updatedAt });
      } else {
        const task = tasks.find((item) => item.id === id);
        if (!task) return;
        await store.setTask({ ...task, todoState: nextState(task.todoState), updatedAt });
      }
    } catch (error) {
      message = error instanceof Error ? error.message : t("todoUpdateFailed");
      onSaveError?.(message);
    }
  }

  function beginEdit(card: (typeof cards)[number], event: MouseEvent) {
    event.stopPropagation();
    editing = `${card.kind}:${card.id}`;
    removeAsked = false;
    editTitle = card.title;
    editChapter = card.chapterId;
    editNote = card.kind === "note" ? "" : card.noteId;
  }

  async function saveEdit(card: (typeof cards)[number]) {
    const title = editTitle.trim();
    if (!title) return;
    const updatedAt = new Date().toISOString();
    try {
      if (card.kind === "note") {
        const note = store.find(card.id);
        if (!note) return;
        await store.setNote({ ...note, title, updatedAt });
      } else {
        const task = tasks.find((item) => item.id === card.id);
        if (!task) return;
        await store.setTask({ ...task, title, chapterId: editChapter, noteId: editNote, updatedAt });
      }
      editing = null;
    } catch (error) {
      message = error instanceof Error ? error.message : t("todoUpdateFailed");
      onSaveError?.(message);
    }
  }

  async function removeCard(card: (typeof cards)[number]) {
    try {
      if (card.kind === "note") {
        const note = store.find(card.id);
        if (!note) return;
        await store.setNote({ ...note, todoState: null, updatedAt: new Date().toISOString() });
      } else {
        await store.deleteTask(card.id);
      }
      editing = null;
    } catch (error) {
      message = error instanceof Error ? error.message : t("todoRemoveFailed");
      onSaveError?.(message);
    }
  }

  async function add() {
    const title = draft.trim();
    if (!title) return;
    const task: Task = {
      id: crypto.randomUUID(),
      projectId,
      title,
      todoState: "todo",
      updatedAt: new Date().toISOString(),
      chapterId: filter !== "open" && filter !== "notes" && filter !== "book" ? filter : "",
      noteId: "",
    };
    draft = "";
    try {
      await store.addTask(task, true);
    } catch (error) {
      message = error instanceof Error ? error.message : t("todoAddFailed");
      onSaveError?.(message);
    }
  }
</script>

<section class="board">
    <aside>
      <div class="switch" role="tablist">
        <button type="button" role="tab" onclick={() => onShowNotes?.()}>{t("notes")} <span>{noteCount}</span></button>
        <button type="button" class="on" role="tab" aria-selected="true">{t("todos")} <span>{openCount}</span></button>
      </div>
      <p class="eyebrow">{t("show")}</p>
      <button type="button" class="row" class:active={filter === "open"} onclick={() => (filter = "open")}>
        <span>{t("openTodosFilter")}</span><span>{openCount}</span>
      </button>
      <button type="button" class="row" class:active={filter === "notes"} onclick={() => (filter = "notes")}>
        <span>{t("fromNotes")}</span>
        <span>{cards.filter((card) => card.state !== "done" && (card.noteId || card.kind === "note")).length}</span>
      </button>
      <p class="eyebrow">{t("byChapter")}</p>
      <!-- Only chapters that have open to-dos, with the whole book last, as in the design. -->
      {#each ordered as chapter, index (chapter.id)}
        {@const open = cards.filter((card) => card.state !== "done" && card.chapterId === chapter.id).length}
        {#if open > 0 || filter === chapter.id}
          <button type="button" class="row" class:active={filter === chapter.id} onclick={() => (filter = chapter.id)}>
            <span>{index + 1} · {chapter.title}</span>
            <span>{open}</span>
          </button>
        {/if}
      {/each}
      <button type="button" class="row muted" class:active={filter === "book"} onclick={() => (filter = "book")}>
        <span>{t("wholeProject")}</span>
        <span>{cards.filter((card) => card.state !== "done" && card.chapterId === "" && card.kind === "task").length}</span>
      </button>
    </aside>

  <div class="desk">
    <form
      class="quick"
      onsubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      <span>+</span>
      <input bind:value={draft} placeholder={t("addTodoHint")} aria-label={t("addTodo")} />
      <span class="hint">{t("enterToAdd")}</span>
    </form>
    {#if cards.length === 0}
      <EmptyState kind="tasks" text={t("emptyTodosLine")} />
    {:else}
    <div class="columns">
      {#each columns as column (column.id)}
        {@const items = cards.filter((card) => card.state === column.id && visible(card))}
        <section>
          <h2><i class="dot {column.id}" aria-hidden="true"></i>{t(column.key)} <span>{items.length}</span></h2>
          {#each items as card (card.kind + card.id)}
            <article class="slip" class:done={column.id === "done"}>
              <button type="button" class="title" onclick={() => void cycle(card.id, card.kind)}>{card.title}</button>
              <span class="tags">
                {#if card.kind === "task"}
                  <span class="tag">{chapterLabel(card.chapterId)}</span>
                {/if}
                {#if card.noteTitle && card.kind === "task"}
                  <span class="tag note">{card.noteTitle}</span>
                {:else if card.kind === "note"}
                  <span class="tag note">{card.noteTitle}</span>
                {/if}
              </span>
              <button type="button" class="quiet" onclick={(event) => beginEdit(card, event)}>{t("edit")}</button>
              {#if editing === `${card.kind}:${card.id}`}
                <form
                  class="edit"
                  onsubmit={(event) => {
                    event.preventDefault();
                    void saveEdit(card);
                  }}
                >
                  <input bind:value={editTitle} aria-label={t("todoTitle")} />
                  {#if card.kind === "task"}
                    <select bind:value={editChapter} aria-label={t("chapter")}>
                      <option value="">{t("wholeProject")}</option>
                      {#each ordered as chapter, index (chapter.id)}
                        <option value={chapter.id}>{index + 1} · {chapter.title}</option>
                      {/each}
                    </select>
                    <select bind:value={editNote} aria-label={t("note")}>
                      <option value="">{t("noNote")}</option>
                      {#each notes as note (note.id)}
                        <option value={note.id}>{note.title}</option>
                      {/each}
                    </select>
                  {/if}
                  <button type="submit">{t("save")}</button>
                  {#if card.kind === "note"}
                    <!-- A note only leaves the board; the note itself stays. -->
                    <button type="button" onclick={() => void removeCard(card)}>{t("delete")}</button>
                  {:else if removeAsked}
                    <p class="ask" role="alert">{t("deleteTodoQuestion")}</p>
                    <span class="ask-buttons">
                      <button type="button" onclick={() => void removeCard(card)}>{t("delete")}</button>
                      <button type="button" onclick={() => (removeAsked = false)}>{t("cancel")}</button>
                    </span>
                  {:else}
                    <button type="button" onclick={() => (removeAsked = true)}>{t("delete")}</button>
                  {/if}
                </form>
              {/if}
            </article>
          {/each}
        </section>
      {/each}
    </div>
    {/if}
    {#if message || store.error}
      <p class="error" role="alert">{message || store.error}</p>
    {/if}
  </div>
</section>

<style>
  .board {
    display: grid;
    grid-template-columns: var(--pv-sidebar-wide-w) minmax(0, 1fr);
    height: 100%;
    min-height: 0;
    background: var(--pv-desk);
    color: var(--pv-text);
  }

  aside {
    overflow: auto;
    padding: 16px 12px;
    border-right: 1px solid var(--pv-line);
    background: var(--pv-chrome);
  }

  .switch {
    display: flex;
    margin-bottom: 8px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-sm);
    overflow: hidden;
  }

  .switch button,
  .row {
    border: 0;
    background: transparent;
    color: var(--pv-text);
    text-align: left;
  }

  .switch button {
    flex: 1;
    padding: 6px 0;
    text-align: center;
    font-size: var(--pv-text-md);
  }

  .switch button.on {
    background: var(--pv-mark-bg);
    color: var(--pv-mark-fg);
    font-weight: 600;
  }

  .switch button:not(.on):hover {
    background: var(--pv-selected);
  }

  .switch button:not(.on):active,
  .row:active {
    background: var(--pv-pressed);
  }

  .switch span {
    opacity: 0.6;
  }

  .eyebrow {
    margin: 12px 8px 4px;
    font-size: var(--pv-text-xs);
    letter-spacing: var(--pv-track-eyebrow);
    text-transform: uppercase;
    color: var(--pv-text-faint);
    font-weight: 600;
  }

  .row {
    display: flex;
    justify-content: space-between;
    width: 100%;
    border-radius: var(--pv-radius-xs);
    padding: 7px 10px;
    font-size: var(--pv-text-base);
  }

  .row.active,
  .row:hover {
    background: var(--pv-selected);
  }

  .row.active {
    font-weight: 600;
  }

  .row span:last-child {
    color: var(--pv-text-faint);
    font-weight: 400;
  }

  .desk {
    min-width: 0;
    overflow: auto;
    padding: 26px 32px 48px;
    /* The same lamp glow as behind the page, in Candlelit and Moonlit (Daylight has none). */
    background: radial-gradient(closest-side, var(--pv-glow), color-mix(in srgb, var(--pv-glow) 36%, transparent) 55%, transparent) 50% 120px / 900px 700px no-repeat;
  }

  .quick {
    display: flex;
    align-items: center;
    gap: 10px;
    width: min(560px, 100%);
    height: 38px;
    margin-bottom: 22px;
    padding: 0 14px;
    background: var(--pv-paper);
    box-shadow: var(--pv-shadow-field);
    color: var(--pv-ink-muted);
  }

  .quick span:first-child {
    color: var(--pv-ink-accent);
    font-size: 17px;
  }

  .quick input {
    flex: 1;
    border: 0;
    background: transparent;
    color: var(--pv-ink);
  }

  .hint {
    font-size: var(--pv-text-sm);
  }

  .columns {
    display: flex;
    gap: 24px;
    align-items: flex-start;
  }

  section {
    flex: 1;
    min-width: 0;
  }

  h2 {
    margin: 0 0 12px;
    font-family: var(--pv-font-heading);
    font-size: var(--pv-heading-md);
    font-weight: 400;
  }

  h2 span {
    color: var(--pv-text-faint);
    font-family: var(--pv-font-ui);
    font-size: var(--pv-text-sm);
  }

  /* The same dots as chapter status: hollow to do, accent doing, sage done. */
  .dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 8px;
    vertical-align: middle;
    border-radius: 50%;
    box-sizing: border-box;
    border: 1.5px solid var(--pv-text-faint);
  }

  .dot.doing {
    border: 0;
    background: var(--pv-accent);
  }

  .dot.done {
    border: 0;
    background: var(--pv-status-final);
  }

  .row.muted:not(.active) {
    color: var(--pv-text-muted);
  }

  .slip button.title,
  .slip button.quiet {
    border: 0;
    background: transparent;
    color: inherit;
    text-align: left;
    padding: 0;
    font: inherit;
  }

  .slip .edit {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  /* The slip is paper, so its fields are quiet wells of ink that stay light in every theme. */
  .slip .edit {
    color-scheme: light;
  }

  .slip .edit input,
  .slip .edit select {
    font: inherit;
    color: var(--pv-ink);
    background: var(--pv-ink-chip);
    border: 0;
    border-radius: var(--pv-radius-xs);
    padding: 0.3rem 0.45rem;
  }

  .slip .edit button {
    align-self: flex-start;
    border: 0;
    border-radius: var(--pv-radius-xs);
    padding: 0.2rem 0.6rem;
    background: var(--pv-ink-chip);
    color: var(--pv-ink-chip-text);
  }

  .slip .edit button:hover {
    background: var(--pv-ink-tint);
    color: var(--pv-ink-tint-text);
  }

  .slip .edit .ask {
    margin: 0.2rem 0 0;
  }

  .slip .edit .ask-buttons {
    display: flex;
    gap: 0.35rem;
  }

  .slip {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    margin-bottom: 10px;
    padding: 14px 16px;
    border: 0;
    text-align: left;
    background-color: var(--pv-paper);
    background-image: var(--pv-grain);
    box-shadow: var(--pv-shadow-slip);
    color: var(--pv-ink);
    font-size: var(--pv-text-lg);
  }

  /* A slip lifts a little under the pointer, as the design's slips do. */
  .slip {
    transition: transform var(--pv-dur) var(--pv-ease);
  }

  .slip:hover {
    transform: translateY(-2px);
  }

  :global(:root[data-gentle="true"]) .slip:hover {
    transform: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .slip:hover {
      transform: none;
    }
  }

  .slip.done {
    color: var(--pv-ink-muted);
    text-decoration: line-through;
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    text-decoration: none;
  }

  .tag {
    padding: 2px 6px;
    border-radius: var(--pv-radius-xs);
    background: var(--pv-ink-chip);
    color: var(--pv-ink-chip-text);
    font-size: 11px;
    line-height: 1.35;
  }

  .tag.note {
    background: var(--pv-ink-tint);
    color: var(--pv-ink-tint-text);
  }

  .error {
    color: var(--pv-danger);
  }
</style>
