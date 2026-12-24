<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { APP_NAME } from "$lib/edition";
  import type { Editor } from "@tiptap/core";
  import { tick } from "svelte";
  import { fontName, pointSize, type ManuscriptFont, type PaperMode, type PaperSize } from "$lib/prefs";
  import { isLeadLine } from "$lib/chapters/page";
  import { chooseImageFile } from "$lib/storage/backup";
  import { HIGHLIGHTS, TEXT_COLOURS, highlightColour, textColour, type HighlightColour, type TextColour } from "./colours";
  import { imageType, shrinkImage } from "./imageSize";
  import Icon from "./Icon.svelte";
  import { num, t } from "$lib/ui.svelte";

  let {
    editor,
    revision,
    chaptersOpen,
    notesOpen,
    todosOpen,
    goalsOpen,
    notesCount = 0,
    todosCount = 0,
    wordsToday = 0,
    onToggleChapters,
    onToggleNotes,
    onToggleTodos,
    onToggleGoals,
    findOpen = false,
    onFind,
    manuscriptFont,
    manuscriptPt,
    loadNotes,
    onReplace,
    onComment,
    onNotice,
    expanded = true,
    onExpanded = () => undefined,
    paper = "continuous",
    paperSize = "a4",
    onPaper = () => undefined,
    onZen = () => undefined,
    repetitions = false,
    onRepetitions = () => undefined,
  }: {
    editor: Editor | null;
    revision: number;
    chaptersOpen: boolean;
    notesOpen: boolean;
    todosOpen: boolean;
    goalsOpen: boolean;
    /** Notes the open chapter mentions, its open to-dos and the words written today, shown on the panel toggles. */
    notesCount?: number;
    todosCount?: number;
    wordsToday?: number;
    onToggleChapters: () => void;
    onToggleNotes: () => void;
    onToggleTodos: () => void;
    onToggleGoals: () => void;
    /** Whether find is open: its button is lit, and a press closes it. */
    findOpen?: boolean;
    onFind: () => void;
    /** The manuscript's own font and size, from Settings: what words without their own have. */
    manuscriptFont: ManuscriptFont;
    /** The writing's text size in points. */
    manuscriptPt: number;
    onReplace: () => void;
    /** The book's notes, for "Link a note". */
    loadNotes: () => Promise<{ id: string; title: string; aliases: string }[]>;
    /** Comments the selection, or the word at the cursor. */
    onComment: () => void;
    /** Says something on the page for a few seconds, such as why the title line turned a change away. */
    onNotice?: (message: string) => void;
    /** Whether the full toolbar is open, and how to open or close it. */
    expanded?: boolean;
    onExpanded?: (open: boolean) => void;
    /** The page in Write (Settings → Paper), chosen here too. */
    paper?: PaperMode;
    paperSize?: PaperSize;
    onPaper?: (paper: PaperMode, size: PaperSize) => void;
    onZen?: () => void;
    /** Whether repetitions are marked on the page, and the switch for them. */
    repetitions?: boolean;
    onRepetitions?: (on: boolean) => void;
  } = $props();

  /** One list for the page: continuous, or sheets of A4 or A5. */
  function pickPaper(value: string) {
    if (value === "a4" || value === "a5") onPaper("pages", value);
    else onPaper("continuous", paperSize);
  }

  /**
   * What the buttons show depends on this: the marks and blocks where the cursor is, and whether there is anything
   * to undo or redo. It is worked out at each change, cheaply, and the buttons ask the editor again only when it
   * differs, not at every key typed (ARCH-21). Selected words are asked about anew each time: marks run across them.
   */
  const here = $derived.by((): string => {
    const current = ready();
    if (!current || revision < 0) return "";
    const { state } = current;
    const { selection } = state;
    if (!selection.empty) return `words ${revision}`;
    const marks = (state.storedMarks ?? selection.$from.marks()).map((mark) => mark.type.name + JSON.stringify(mark.attrs));
    const blocks: string[] = [];
    for (let depth = selection.$from.depth; depth > 0; depth -= 1) {
      const node = selection.$from.node(depth);
      blocks.push(node.type.name + JSON.stringify(node.attrs));
    }
    return `${marks.join(",")}|${blocks.join(",")}|${current.can().undo()},${current.can().redo()}`;
  });

  // The font and size where the cursor is, as Word's boxes show them (TOOL-6): the words' own, or the manuscript's.
  const fontHere = $derived.by((): ManuscriptFont => {
    const current = ready();
    if (!current || here === "") return manuscriptFont;
    return fontName(current.getAttributes("font").name, manuscriptFont);
  });
  const sizeHere = $derived.by((): number => {
    const current = ready();
    if (!current || here === "") return manuscriptPt;
    return pointSize(current.getAttributes("fontSize").pt, manuscriptPt);
  });
  // Word's sizes (but 10.5, which would widen the box past the laptop's row), the manuscript's and the one
  // where the cursor is.
  const textSizes = $derived([...new Set([8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36, 48, manuscriptPt, sizeHere])].sort((a, b) => a - b));

  /** A font for the selected words, or what is typed next (TOOL-6); the manuscript's own font is no mark at all. */
  function pickFont(name: ManuscriptFont) {
    const chain = ready()?.chain().focus();
    if (!chain) return;
    if (name === manuscriptFont) chain.unsetMark("font").run();
    else chain.setMark("font", { name }).run();
  }

  /** A size for the selected words, or what is typed next (TOOL-6); the manuscript's own size is no mark at all. */
  function pickSize(pt: number) {
    const chain = ready()?.chain().focus();
    if (!chain) return;
    if (pt === manuscriptPt) chain.unsetMark("fontSize").run();
    else chain.setMark("fontSize", { pt }).run();
  }

  // The full toolbar's state comes from Settings (open by default) and goes back there.
  // The quiet row's one Alignment button opens the four alignments (design TOOL-8).
  let alignOpen = $state(false);
  let alignWrap = $state<HTMLElement | undefined>(undefined);
  // The text colour and highlight the buttons put on, the last ones chosen, as in Word (TOOL-5).
  let inkChoice = $state<TextColour>("accent");
  let litChoice = $state<HighlightColour>("yellow");
  let palette = $state<"ink" | "lit" | null>(null);
  // Each colour's button, arrow and colours, by which it is.
  let colourWraps = $state<Record<"ink" | "lit", HTMLElement | undefined>>({ ink: undefined, lit: undefined });

  function putColour(kind: "ink" | "lit", name: string) {
    palette = null;
    if (kind === "ink") inkChoice = textColour(name).name;
    else litChoice = highlightColour(name).name;
    ready()?.chain().focus().setMark(kind === "ink" ? "textColor" : "highlight", { color: name }).run();
  }

  // Where the keyboard was when the colours opened: the page after a click, the arrow from the keyboard.
  let paletteOpener: HTMLElement | null = null;

  async function openPalette(kind: "ink" | "lit", event: MouseEvent) {
    if (palette === kind) {
      palette = null;
      return;
    }
    paletteOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    palette = kind;
    // Opened with Enter or Space, the keyboard goes into the colours, as into a menu.
    if (event.detail === 0) {
      await tick();
      colourWraps[kind]?.querySelector<HTMLButtonElement>(".palette button")?.focus();
    }
  }

  function takeColour(kind: "ink" | "lit") {
    palette = null;
    ready()?.chain().focus().unsetMark(kind === "ink" ? "textColor" : "highlight").run();
  }
  let linkOpen = $state(false);
  let notePicker = $state(false);
  let noteChoices = $state<{ id: string; title: string; aliases: string }[]>([]);
  let noteQuery = $state("");
  // A problem with the last insert (a picture that wouldn't load, a footnote on the title line), for a few seconds.
  let problem = $state("");
  let problemTimer: ReturnType<typeof setTimeout> | null = null;
  let linkDraft = $state("https://");

  type Tool = {
    icon?: string;
    glyph?: string;
    title: string;
    wide?: boolean;
    pressed?: boolean;
    disabled?: boolean;
    run: () => void;
  };

  function ready(): Editor | null {
    if (!editor || editor.isDestroyed) return null;
    return editor;
  }

  function format(
    title: string,
    active: (current: Editor) => boolean,
    command: (current: Editor) => void,
    glyph?: string,
    icon?: string,
    enabled: (current: Editor) => boolean = () => true,
  ): Tool {
    const current = ready();
    return {
      icon,
      glyph,
      title,
      pressed: here !== "" && current !== null && active(current),
      disabled: here === "" || current === null || !enabled(current),
      run: () => {
        const next = ready();
        if (next) command(next);
      },
    };
  }

  const styleValue = $derived.by(() => {
    const current = ready();
    if (!current || here === "") return "p";
    if (current.isActive("heading", { level: 1 })) return "h1";
    if (current.isActive("heading", { level: 2 })) return "h2";
    if (current.isActive("heading", { level: 3 })) return "h3";
    return "p";
  });

  const marks = $derived([
    format(`${t("bold")} (Ctrl+B)`, (current) => current.isActive("bold"), (current) => current.chain().focus().toggleBold().run(), "B"),
    format(`${t("italic")} (Ctrl+I)`, (current) => current.isActive("italic"), (current) => current.chain().focus().toggleItalic().run(), "I"),
    format(`${t("underline")} (Ctrl+U)`, (current) => current.isActive("underline"), (current) => current.chain().focus().toggleUnderline().run(), "U"),
    format(t("strikethrough"), (current) => current.isActive("strike"), (current) => current.chain().focus().toggleStrike().run(), "S"),
  ]);

  const history = $derived([
    format(`${t("undo")} (Ctrl+Z)`, () => false, (current) => current.chain().focus().undo().run(), undefined, "undo", (current) => current.can().undo()),
    format(`${t("redo")} (Ctrl+Y)`, () => false, (current) => current.chain().focus().redo().run(), undefined, "redo", (current) => current.can().redo()),
  ]);

  const blocks = $derived([
    format(t("bulletedList"), (current) => current.isActive("bulletList"), restyle((current) => current.chain().focus().toggleBulletList().run()), undefined, "list"),
    format(t("numberedList"), (current) => current.isActive("orderedList"), restyle((current) => current.chain().focus().toggleOrderedList().run()), undefined, "listOrdered"),
    format(t("alignLeft"), (current) => current.isActive({ textAlign: "left" }), restyle((current) => current.chain().focus().setTextAlign("left").run()), undefined, "alignLeft"),
    format(t("alignCenter"), (current) => current.isActive({ textAlign: "center" }), restyle((current) => current.chain().focus().setTextAlign("center").run()), undefined, "alignCenter"),
    format(t("alignRight"), (current) => current.isActive({ textAlign: "right" }), restyle((current) => current.chain().focus().setTextAlign("right").run()), undefined, "alignRight"),
    format(t("justify"), (current) => current.isActive({ textAlign: "justify" }), restyle((current) => current.chain().focus().setTextAlign("justify").run()), undefined, "alignJustify"),
  ]);

  function applyStyle(value: string) {
    const current = ready();
    if (!current || onTitleLine(current, t("leadLineStyle"))) return;
    const chain = current.chain().focus();
    if (value === "h1") chain.toggleHeading({ level: 1 }).run();
    else if (value === "h2") chain.toggleHeading({ level: 2 }).run();
    else if (value === "h3") chain.toggleHeading({ level: 3 }).run();
    else chain.setParagraph().run();
  }

  function sceneBreak() {
    const current = ready();
    if (!current || onTitleLine(current, t("leadLineStyle"))) return;
    current
      .chain()
      .focus()
      .insertContent({
        type: "paragraph",
        attrs: { textAlign: "center" },
        content: [{ type: "text", text: "* *" }],
      })
      .run();
  }

  function quote() {
    const current = ready();
    if (!current || onTitleLine(current, t("leadLineStyle"))) return;
    current.chain().focus().toggleBlockquote().run();
  }

  function shiftIndent(delta: number) {
    const current = ready();
    if (!current || onTitleLine(current, t("leadLineStyle"))) return;
    const type = current.isActive("heading") ? "heading" : "paragraph";
    const indent = Number(current.getAttributes(type).indent ?? 0);
    // With no indent left to take back, a first line set in by Tab goes back too.
    const flush = delta < 0 && indent === 0 ? { firstLine: false } : {};
    current.chain().focus().updateAttributes(type, { indent: Math.max(0, Math.min(6, indent + delta)), ...flush }).run();
  }

  const pickable = $derived(
    noteChoices
      .filter((note) => `${note.title},${note.aliases}`.toLowerCase().includes(noteQuery.trim().toLowerCase()))
      .slice(0, 12),
  );
  const onNoteLink = $derived(here !== "" && ready()?.isActive("noteLink") === true);

  async function openNotePicker() {
    if (notePicker) {
      notePicker = false;
      return;
    }
    const current = ready();
    if (current && onTitleLine(current)) return;
    noteQuery = "";
    notePicker = true;
    try {
      noteChoices = [...(await loadNotes())].sort((a, b) => a.title.localeCompare(b.title));
    } catch {
      noteChoices = [];
    }
  }

  function say(message: string) {
    problem = message;
    if (problemTimer) clearTimeout(problemTimer);
    problemTimer = setTimeout(() => (problem = ""), 8000);
  }

  /** Whether the cursor is in the page's title or part line, which hold plain text only; says so if it is. */
  function onTitleLine(current: Editor, message = t("plainLeadLines")): boolean {
    if (!isLeadLine(current.state.doc, current.state.selection.$from.index(0))) return false;
    if (onNotice) onNotice(message);
    else say(message);
    return true;
  }

  /** A change of a line's style, which the title and part lines keep. */
  function restyle(command: (current: Editor) => void): (current: Editor) => void {
    return (current) => {
      if (!onTitleLine(current, t("leadLineStyle"))) command(current);
    };
  }

  /** Links the selected words to a note, or writes the note's name at the cursor as a link. */
  function linkNote(note: { id: string; title: string }) {
    const current = ready();
    notePicker = false;
    if (!current || onTitleLine(current)) return;
    const attrs = { noteId: note.id, title: note.title };
    if (current.state.selection.empty) {
      current.chain().focus().insertContent({ type: "text", text: note.title, marks: [{ type: "noteLink", attrs }] }).run();
    } else {
      current.chain().focus().setMark("noteLink", attrs).run();
    }
  }

  /** Adds a footnote after the cursor and selects it, so its note can be written straight away. */
  function insertFootnote() {
    const current = ready();
    if (!current || onTitleLine(current)) return;
    const at = current.state.selection.to;
    current.chain().focus().insertContentAt(at, { type: "footnote", attrs: { text: "" } }).setNodeSelection(at).run();
  }

  function unlinkNote() {
    notePicker = false;
    ready()?.chain().focus().extendMarkRange("noteLink").unsetMark("noteLink").run();
  }

  function applyLink() {
    const current = ready();
    const href = linkDraft.trim();
    if (!current || !href) return;
    if (current.state.selection.empty) {
      current.chain().focus().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    } else {
      current.chain().focus().setMark("link", { href }).run();
    }
    linkOpen = false;
  }

  async function askImage() {
    problem = "";
    const current = ready();
    if (current && onTitleLine(current, t("leadLineStyle"))) return;
    try {
      const path = await chooseImageFile();
      if (!path) return;
      const bytes = await invoke<number[]>("read_image_file", { path });
      const blob = new Blob([new Uint8Array(bytes)], { type: imageType(path) });
      const original = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      const src = await shrinkImage(original);
      ready()?.chain().focus().insertContent({ type: "image", attrs: { src, alt: "" } }).run();
    } catch (error) {
      say(t("pictureFailed", { error: error instanceof Error ? error.message : String(error) }));
    }
  }

  function clearFormatting() {
    const current = ready();
    if (!current) return;
    // The title and part lines stay what they are; only their words lose any formatting.
    if (isLeadLine(current.state.doc, current.state.selection.$from.index(0))) current.chain().focus().unsetAllMarks().run();
    else current.chain().focus().unsetAllMarks().clearNodes().run();
  }
</script>

<div class="ribbon" class:expanded role="toolbar" aria-label={t("writingTools")}>
  {#if !expanded}
    <select aria-label={t("paragraphStyle")} value={styleValue} onchange={(event) => applyStyle(event.currentTarget.value)}>
      <option value="p">{t("normalText")}</option>
      <option value="h1">{t("heading1")}</option>
      <option value="h2">{t("heading2")}</option>
      <option value="h3">{t("heading3")}</option>
    </select>
    <span class="rule"></span>
    {#each marks as tool (tool.title)}
      {@render toolButton(tool)}
    {/each}
    <span class="rule"></span>
    {@render toolButton(blocks[0])}
    {@render alignMenu()}
    <button type="button" class="tool serif" title={t("blockQuote")} aria-label={t("blockQuote")} onmousedown={(event) => event.preventDefault()} onclick={quote}>“</button>
    <button type="button" class="tool scene" title={t("sceneBreak")} aria-label={t("sceneBreak")} onmousedown={(event) => event.preventDefault()} onclick={sceneBreak}>* *</button>
    <span class="rule"></span>
    <button type="button" class="more" onclick={() => onExpanded(true)}>
      {t("allTools")}
      <Icon name="chevronDown" />
    </button>
    <span class="spacer"></span>
    <button type="button" class="tool" class:active={chaptersOpen} title={t("chapters")} aria-label={t("chapters")} aria-pressed={chaptersOpen} onclick={onToggleChapters}>
      <Icon name="chapters" />
    </button>
    <!-- The chapter panel beside the page: its to-dos and the notes it mentions (design round 5). -->
    <button type="button" class="panel-toggle" class:on={todosOpen} aria-pressed={todosOpen} title={t("todosPanel")} onclick={onToggleTodos}>
      <Icon name="listTodo" />{t("todos")}<span class="count">{todosCount}</span>
    </button>
    <button type="button" class="panel-toggle" class:on={notesOpen} aria-pressed={notesOpen} title={t("notesPanel")} onclick={onToggleNotes}>
      <Icon name="newNote" />{t("notes")}<span class="count">{notesCount}</span>
    </button>
    <button type="button" class="panel-toggle" class:on={goalsOpen} aria-pressed={goalsOpen} title={t("goalsPanel")} onclick={onToggleGoals}>
      <Icon name="target" />{t("wordGoals")}<span class="count">{num(wordsToday)}</span>
    </button>
    <span class="rule"></span>
    <!-- Find with its name, lit while open (owner, 13 October). -->
    <button type="button" class="panel-toggle" class:on={findOpen} aria-pressed={findOpen} title={`${t("find")} (Ctrl+F)`} onmousedown={(event) => event.preventDefault()} onclick={onFind}>
      <Icon name="search" />{t("find")}
    </button>
    <span class="rule"></span>
    <select class="paper-pick" aria-label={t("paper")} title={t("paper")} value={paper === "pages" ? paperSize : "continuous"} onchange={(event) => pickPaper(event.currentTarget.value)}>
      <option value="continuous">{t("paperContinuous")}</option>
      <option value="a4">{t("pagesA4")}</option>
      <option value="a5">{t("pagesA5")}</option>
    </select>
    <button type="button" class="tool" class:active={repetitions} title={t("repetitionsHint")} aria-label={t("repetitions")} aria-pressed={repetitions} onclick={() => onRepetitions(!repetitions)}><Icon name="repeat" /></button>
    <button type="button" class="tool" title={t("zen")} aria-label={t("zen")} onclick={onZen}><Icon name="moon" /></button>
  {:else}
    {@render group(t("groupHistory"), history)}
    <section class="group">
      <div class="tools picks">
        <select aria-label={t("paragraphStyle")} value={styleValue} onchange={(event) => applyStyle(event.currentTarget.value)}>
          <option value="p">{t("normalText")}</option>
          <option value="h1">{t("heading1")}</option>
          <option value="h2">{t("heading2")}</option>
          <option value="h3">{t("heading3")}</option>
        </select>
        <select aria-label={t("fontPick")} value={fontHere} onchange={(event) => pickFont(event.currentTarget.value as ManuscriptFont)}>
          <option value="literata">Literata</option>
          <option value="garamond">Garamond</option>
          <option value="typewriter">{t("fontTypewriter")}</option>
        </select>
        <select aria-label={t("textSize")} value={sizeHere} onchange={(event) => pickSize(Number(event.currentTarget.value))}>
          {#each textSizes as size (size)}
            <option value={size}>{num(size)}</option>
          {/each}
        </select>
      </div>
      <p>{t("groupText")}</p>
    </section>
    <section class="group">
      <div class="tools">
        {#each marks as tool (tool.title)}
          {@render toolButton(tool)}
        {/each}
        <button type="button" class="tool" title={t("superscript")} aria-label={t("superscript")} onmousedown={(event) => event.preventDefault()} onclick={() => ready()?.chain().focus().toggleMark("superscript").run()}>x²</button>
        {@render colourTool("ink")}
        {@render colourTool("lit")}
        <button type="button" class="tool" title={t("clearFormatting")} aria-label={t("clearFormatting")} onmousedown={(event) => event.preventDefault()} onclick={clearFormatting}>
          <Icon name="clearFormat" />
        </button>
      </div>
      <p>{t("groupFormat")}</p>
    </section>
    <section class="group">
      <div class="tools">
        {@render toolButton(blocks[0])}
        {@render toolButton(blocks[1])}
        <span class="aligns">
          {#each blocks.slice(2, 6) as tool (tool.title)}
            {@render toolButton(tool)}
          {/each}
        </span>
        <span class="align-fold">{@render alignMenu()}</span>
        <button type="button" class="tool" title={t("decreaseIndent")} aria-label={t("decreaseIndent")} onmousedown={(event) => event.preventDefault()} onclick={() => shiftIndent(-1)}><Icon name="outdent" /></button>
        <button type="button" class="tool" title={t("increaseIndent")} aria-label={t("increaseIndent")} onmousedown={(event) => event.preventDefault()} onclick={() => shiftIndent(1)}><Icon name="indent" /></button>
      </div>
      <p>{t("groupParagraph")}</p>
    </section>
    <section class="group">
      <div class="tools">
        <button type="button" class="tool serif" title={t("blockQuote")} aria-label={t("blockQuote")} onmousedown={(event) => event.preventDefault()} onclick={quote}>“</button>
        <button type="button" class="tool scene" title={t("sceneBreak")} aria-label={t("sceneBreak")} onmousedown={(event) => event.preventDefault()} onclick={sceneBreak}>* *</button>
        <button type="button" class="tool" title={t("image")} aria-label={t("image")} onmousedown={(event) => event.preventDefault()} onclick={() => void askImage()}><Icon name="image" /></button>
        <button type="button" class="tool" class:active={linkOpen} title={t("link")} aria-label={t("link")} aria-pressed={linkOpen} onmousedown={(event) => event.preventDefault()} onclick={() => (linkOpen = !linkOpen)}><Icon name="link" /></button>
        {#if linkOpen}
          <form
            class="link-form"
            onsubmit={(event) => {
              event.preventDefault();
              applyLink();
            }}
          >
            <input bind:value={linkDraft} aria-label={t("linkAddress")} />
            <button type="submit" class="tool text wide">{t("add")}</button>
          </form>
        {/if}
        <button type="button" class="tool serif" title={t("footnote")} aria-label={t("footnote")} onmousedown={(event) => event.preventDefault()} onclick={insertFootnote}>¹</button>
        <button type="button" class="tool" title={`${t("comment")} (Ctrl+Alt+M)`} aria-label={t("comment")} onmousedown={(event) => event.preventDefault()} onclick={onComment}>
          <Icon name="comment" />
        </button>
        {#if problem}
          <span class="problem" role="alert">{problem}</span>
        {/if}
      </div>
      <p>{t("groupInsert")}</p>
    </section>
    <section class="group">
      <div class="tools">
        <span class="picker-wrap">
          <button type="button" class="tool note-link" class:active={notePicker || onNoteLink} title={t("linkNote")} aria-label={t("linkNote")} aria-expanded={notePicker} onmousedown={(event) => event.preventDefault()} onclick={() => void openNotePicker()}>[[ ]]</button>
          {#if notePicker}
            <div class="note-picker" role="dialog" aria-label={t("linkNote")}>
              <!-- svelte-ignore a11y_autofocus -->
              <input bind:value={noteQuery} placeholder={t("findNote")} aria-label={t("findNote")} autofocus />
              <ul>
                {#each pickable as note (note.id)}
                  <li><button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => linkNote(note)}>{note.title}</button></li>
                {:else}
                  <li class="empty">{noteChoices.length ? t("notFound") : t("noNotesToLink")}</li>
                {/each}
              </ul>
              {#if onNoteLink}
                <button type="button" class="unlink" onmousedown={(event) => event.preventDefault()} onclick={unlinkNote}>{t("removeNoteLink")}</button>
              {/if}
            </div>
          {/if}
        </span>
        <button type="button" class="tool" class:active={notesOpen} title={t("notesPanel")} aria-label={t("notesPanel")} aria-pressed={notesOpen} onclick={onToggleNotes}><Icon name="notes" /></button>
        <button type="button" class="tool" class:active={todosOpen} title={t("todosPanel")} aria-label={t("todosPanel")} aria-pressed={todosOpen} onclick={onToggleTodos}><Icon name="todos" /></button>
        <button type="button" class="tool" class:active={goalsOpen} title={t("goalsPanel")} aria-label={t("goalsPanel")} aria-pressed={goalsOpen} onclick={onToggleGoals}><Icon name="target" /></button>
      </div>
      <p>{APP_NAME}</p>
    </section>
    <section class="group">
      <div class="tools">
        <button type="button" class="tool" class:active={findOpen} title={`${t("find")} (Ctrl+F)`} aria-label={t("find")} aria-pressed={findOpen} onmousedown={(event) => event.preventDefault()} onclick={onFind}><Icon name="search" /></button>
        <button type="button" class="tool" title={`${t("replace")} (Ctrl+H)`} aria-label={t("replace")} onmousedown={(event) => event.preventDefault()} onclick={onReplace}><Icon name="replace" /></button>
      </div>
      <p>{t("groupFind")}</p>
    </section>
    <!-- The page: continuous or on sheets, and Zen. -->
    <section class="group last">
      <div class="tools picks">
        <select class="paper-pick" aria-label={t("paper")} title={t("paper")} value={paper === "pages" ? paperSize : "continuous"} onchange={(event) => pickPaper(event.currentTarget.value)}>
          <option value="continuous">{t("paperContinuous")}</option>
          <option value="a4">{t("pagesA4")}</option>
          <option value="a5">{t("pagesA5")}</option>
        </select>
        <button type="button" class="tool" class:active={repetitions} title={t("repetitionsHint")} aria-label={t("repetitions")} aria-pressed={repetitions} onclick={() => onRepetitions(!repetitions)}><Icon name="repeat" /></button>
        <button type="button" class="tool" title={t("zen")} aria-label={t("zen")} onclick={onZen}><Icon name="moon" /></button>
      </div>
      <p>{t("groupView")}</p>
    </section>
    <span class="spacer"></span>
    <button type="button" class="more fewer" title={t("fewerTools")} aria-label={t("fewerTools")} onclick={() => onExpanded(false)}>
      <span class="more-label">{t("fewerTools")}</span>
      <Icon name="chevronUp" />
    </button>
  {/if}
</div>

<svelte:window
  onpointerdown={(event) => {
    if (alignOpen && alignWrap && !alignWrap.contains(event.target as Node)) alignOpen = false;
    if (palette && !colourWraps[palette]?.contains(event.target as Node)) palette = null;
  }}
  onkeydown={(event) => {
    if (alignOpen && event.key === "Escape") alignOpen = false;
  }}
  onkeydowncapture={(event) => {
    // Open colours take Esc before the page does, and give the keyboard back where it was.
    if (!palette || event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    palette = null;
    paletteOpener?.focus();
  }}
/>

<!-- Word's text colour and highlight (TOOL-5): the button puts on the colour last chosen, its arrow opens the rest. -->
{#snippet colourTool(kind: "ink" | "lit")}
  {@const ink = kind === "ink"}
  {@const chosen = ink ? textColour(inkChoice) : highlightColour(litChoice)}
  {@const colours = ink ? TEXT_COLOURS : HIGHLIGHTS}
  <span class="colour-wrap" bind:this={colourWraps[kind]}>
    {@render colourButtons(kind, ink, chosen.css)}
    {#if palette === kind}
      <div class="palette" role="menu" aria-label={ink ? t("textColour") : t("highlight")}>
        <button type="button" class="none" role="menuitem" onmousedown={(event) => event.preventDefault()} onclick={() => takeColour(kind)}>
          {ink ? t("colourAutomatic") : t("highlightNone")}
        </button>
        <div class="chips">
          {#each colours as colour (colour.name)}
            <button
              type="button"
              class="chip"
              class:on={colour.name === chosen.name}
              role="menuitemradio"
              aria-checked={colour.name === chosen.name}
              style:background={colour.css}
              title={t(colour.key)}
              aria-label={t(colour.key)}
              onmousedown={(event) => event.preventDefault()}
              onclick={() => putColour(kind, colour.name)}
            ></button>
          {/each}
        </div>
      </div>
    {/if}
  </span>
{/snippet}

{#snippet colourButtons(kind: "ink" | "lit", ink: boolean, css: string)}
  <button
    type="button"
    class="tool"
    class:color={ink}
    style:--chosen={css}
    title={ink ? t("textColour") : t("highlight")}
    aria-label={ink ? t("textColour") : t("highlight")}
    onmousedown={(event) => event.preventDefault()}
    onclick={() => putColour(kind, ink ? inkChoice : litChoice)}
  >
    {#if ink}A{:else}<span class="swatch"></span>{/if}
  </button>
  <button
    type="button"
    class="tool arrow"
    title={ink ? t("textColourMore") : t("highlightMore")}
    aria-label={ink ? t("textColourMore") : t("highlightMore")}
    aria-haspopup="menu"
    aria-expanded={palette === kind}
    onmousedown={(event) => event.preventDefault()}
    onclick={(event) => void openPalette(kind, event)}
  >
    <Icon name="chevronDown" />
  </button>
{/snippet}

{#snippet toolButton(tool: Tool)}
  <button
    type="button"
    class="tool"
    class:active={tool.pressed}
    class:serif={tool.glyph === "I" || tool.glyph === "“"}
    title={tool.title}
    aria-label={tool.title}
    aria-pressed={tool.pressed}
    disabled={tool.disabled}
    onmousedown={(event) => event.preventDefault()}
    onclick={tool.run}
  >
    {#if tool.glyph}
      {tool.glyph}
    {:else if tool.icon}
      <Icon name={tool.icon} />
    {/if}
  </button>
{/snippet}

{#snippet alignMenu()}
  <div class="align-wrap" bind:this={alignWrap}>
    <button
      type="button"
      class="tool"
      title={t("alignment")}
      aria-label={t("alignment")}
      aria-haspopup="menu"
      aria-expanded={alignOpen}
      disabled={!editor}
      onmousedown={(event) => event.preventDefault()}
      onclick={() => (alignOpen = !alignOpen)}
    >
      <Icon name={blocks.slice(2, 6).find((tool) => tool.pressed)?.icon ?? "alignLeft"} />
    </button>
    {#if alignOpen}
      <div class="align-menu" role="menu">
        {#each blocks.slice(2, 6) as tool (tool.icon)}
          <button
            type="button"
            class="tool"
            class:active={tool.pressed}
            role="menuitemradio"
            aria-checked={tool.pressed}
            title={tool.title}
            aria-label={tool.title}
            onmousedown={(event) => event.preventDefault()}
            onclick={() => {
              tool.run();
              alignOpen = false;
            }}
          >
            <Icon name={tool.icon ?? "alignLeft"} />
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/snippet}

{#snippet group(label: string, tools: Tool[])}
  <section class="group">
    <div class="tools">
      {#each tools as tool (tool.title)}
        {@render toolButton(tool)}
      {/each}
    </div>
    <p>{label}</p>
  </section>
{/snippet}

<style>
  .ribbon {
    display: flex;
    align-items: center;
    gap: 4px;
    height: var(--pv-toolbar-h);
    padding: 0 16px;
    flex: none;
    border-bottom: 1px solid var(--pv-line);
    background: var(--pv-chrome);
    color: var(--pv-text-2);
    overflow-x: auto;
  }

  .ribbon.expanded {
    align-items: stretch;
    height: auto;
    padding: 8px 12px 0;
    background: var(--pv-chrome-raised);
    /* A narrow window wraps the groups onto a second row instead of scrolling them sideways,
       and nothing clips the note picker below its button. */
    flex-wrap: wrap;
    row-gap: 6px;
    overflow: visible;
    position: relative;
    z-index: 5;
  }

  select {
    height: var(--pv-tool-h);
    border: 1px solid var(--pv-line-strong);
    background: var(--pv-field);
    color: var(--pv-text);
    border-radius: var(--pv-radius-xs);
    padding: 0 8px;
    font-size: var(--pv-text-md);
  }

  .expanded select {
    background: var(--pv-paper);
    color: var(--pv-ink);
  }

  .rule {
    width: 1px;
    height: 16px;
    background: var(--pv-line);
    margin: 0 4px;
    flex: none;
  }

  .align-wrap {
    position: relative;
    display: flex;
  }

  .align-menu {
    position: absolute;
    top: calc(100% + 4px);
    left: -4px;
    z-index: 6;
    display: flex;
    gap: 1px;
    padding: 3px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-sm);
    background: var(--pv-chrome);
    box-shadow: var(--pv-shadow-window);
  }

  .panel-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: none;
    height: var(--pv-tool-h);
    padding: 0 9px;
    border: 0;
    border-radius: var(--pv-radius-xs);
    background: transparent;
    color: var(--pv-text-muted);
    font-size: var(--pv-text-md);
    white-space: nowrap;
  }

  .panel-toggle :global(svg) {
    width: 14px;
    height: 14px;
  }

  .panel-toggle .count {
    color: var(--pv-text-faint);
    font-weight: 400;
  }

  .panel-toggle:hover {
    background: var(--pv-selected);
  }

  .panel-toggle.on,
  .panel-toggle:active {
    background: var(--pv-pressed);
  }

  .panel-toggle.on {
    color: var(--pv-text);
    font-weight: 600;
  }

  .spacer {
    flex: 1;
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 0 5px;
    border-right: 1px solid var(--pv-divider);
  }

  .group.last {
    border-right: 0;
  }

  .tools {
    display: flex;
    gap: 1px;
    align-items: center;
    flex: 1;
  }

  .picks {
    gap: 4px;
  }

  .group p {
    margin: 0;
    padding-bottom: 5px;
    text-align: center;
    font-size: var(--pv-text-2xs);
    color: var(--pv-text-faint);
  }

  .tool,
  .more {
    display: grid;
    place-items: center;
    height: var(--pv-tool-h);
    border: 0;
    background: transparent;
    color: var(--pv-text-2);
    border-radius: var(--pv-radius-xs);
    padding: 0;
  }

  .tool {
    width: var(--pv-tool-w);
    font-size: var(--pv-text-lg);
    font-weight: 700;
  }

  .tool.serif {
    font-family: var(--pv-font-manuscript);
    font-weight: 400;
    font-size: 18px;
  }

  .tool.scene {
    width: auto;
    padding: 0 6px;
    white-space: nowrap;
    font-size: 12px;
    letter-spacing: 2px;
    font-weight: 400;
  }

  .tool.color {
    font-weight: 600;
    box-shadow: inset 0 -3px var(--chosen, var(--pv-accent));
  }

  .swatch {
    width: 13px;
    height: 11px;
    background: var(--chosen, var(--pv-highlight, #f2dc8f));
    border: 1px solid var(--pv-highlight-edge, #d9bf63);
  }

  /* A colour's button and its narrow arrow, as one, and the palette under them (TOOL-5). */
  .colour-wrap {
    position: relative;
    display: flex;
  }

  .tool.arrow {
    width: 12px;
    padding: 0;
  }

  .tool.arrow :global(svg) {
    width: 10px;
    height: 10px;
  }

  .palette {
    position: absolute;
    top: calc(100% + 4px);
    left: -4px;
    z-index: 6;
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: max-content;
    padding: 6px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-sm);
    background: var(--pv-chrome);
    box-shadow: var(--pv-shadow-window);
  }

  .palette .none {
    height: 26px;
    padding: 0 8px;
    border: 1px solid var(--pv-line);
    border-radius: var(--pv-radius-xs);
    background: var(--pv-field);
    color: var(--pv-text);
    font-size: var(--pv-text-sm);
    text-align: left;
  }

  .palette .none:hover {
    background: var(--pv-selected);
  }

  .chips {
    display: flex;
    gap: 4px;
  }

  .chip {
    width: 20px;
    height: 20px;
    padding: 0;
    border: 1px solid var(--pv-line-strong);
    border-radius: 50%;
  }

  .chip.on {
    box-shadow: 0 0 0 2px var(--pv-chrome), 0 0 0 3px var(--pv-text);
  }

  .tool.text {
    font-family: var(--pv-font-ui);
    font-size: 10px;
    font-weight: 600;
  }

  .tool.wide {
    width: auto;
    padding: 0 6px;
  }

  .picker-wrap {
    position: relative;
  }

  .tool.note-link {
    width: auto;
    padding: 0 5px;
    white-space: nowrap;
    font-family: var(--pv-font-ui);
    font-size: var(--pv-text-sm);
    letter-spacing: 1px;
    color: var(--pv-accent);
  }

  .note-picker {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    z-index: 30;
    width: 15rem;
    padding: 8px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-sm);
    background: var(--pv-chrome);
    box-shadow: var(--pv-shadow-bar);
  }

  .note-picker input {
    width: 100%;
    box-sizing: border-box;
    margin-bottom: 6px;
    padding: 4px 6px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-xs);
    background: var(--pv-field);
    color: var(--pv-text);
  }

  .note-picker ul {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: 14rem;
    overflow: auto;
  }

  .note-picker li button,
  .note-picker .unlink {
    width: 100%;
    padding: 5px 6px;
    border: 0;
    border-radius: var(--pv-radius-xs);
    background: transparent;
    color: var(--pv-text);
    text-align: left;
    font-size: var(--pv-text-md);
  }

  .note-picker li button:hover,
  .note-picker .unlink:hover {
    background: var(--pv-selected);
  }

  .note-picker li button:active,
  .note-picker .unlink:active {
    background: var(--pv-pressed);
  }

  .note-picker .empty {
    padding: 5px 6px;
    color: var(--pv-text-subtle);
    font-size: var(--pv-text-sm);
  }

  .note-picker .unlink {
    margin-top: 4px;
    border-top: 1px solid var(--pv-line);
    border-radius: 0;
    color: var(--pv-text-subtle);
  }

  .link-form {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .problem {
    max-width: 16rem;
    font-size: var(--pv-text-sm);
    line-height: 1.3;
    color: var(--pv-danger);
  }

  .link-form input {
    width: 12rem;
    height: var(--pv-tool-h);
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-xs);
    background: var(--pv-field);
    color: var(--pv-text);
    padding: 0 8px;
  }

  .tool:hover:not(:disabled),
  .more:hover {
    background: var(--pv-selected);
  }

  .tool:active:not(:disabled),
  .more:active {
    background: var(--pv-pressed);
  }

  /* An "on" tool keeps its pressed tint under the pointer too. */
  .tool.active,
  .tool.active:hover:not(:disabled) {
    background: var(--pv-pressed);
    color: var(--pv-text);
  }

  .tool:disabled {
    color: var(--pv-empty);
  }

  .tool :global(svg) {
    width: 15px;
    height: 15px;
  }

  .more {
    display: flex;
    align-items: center;
    gap: 5px;
    width: auto;
    padding: 0 8px;
    font-size: var(--pv-text-md);
    font-weight: 400;
    color: var(--pv-text-muted);
  }

  .more :global(svg) {
    width: 11px;
    height: 11px;
  }

  .fewer {
    align-self: center;
    margin-bottom: 14px;
    background: var(--pv-pressed);
  }

  .aligns {
    display: contents;
  }

  .align-fold {
    display: none;
  }

  /* The page in the toolbar: as wide as its longest choice. */
  .paper-pick {
    padding: 0 4px 0 8px;
  }

  /*
   * On a laptop's screen (Eva's is 1366 or 1536 px wide) the full toolbar folds as Word's ribbon does,
   * so it stays one row: the alignments into one menu and Fewer into its arrow, then a little closer.
   */
  @media (max-width: 1700px) {
    .aligns,
    .more-label {
      display: none;
    }

    .align-fold {
      display: flex;
    }
  }

  @media (max-width: 1450px) {
    .ribbon.expanded {
      padding-left: 8px;
      padding-right: 8px;
    }

    .group {
      padding: 0 3px;
    }

    .expanded .tool:not(.scene, .note-link, .wide, .arrow) {
      width: 26px;
    }
  }
</style>
