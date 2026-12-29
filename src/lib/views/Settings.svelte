<script module lang="ts">
  /** The sections of Settings, by which the page opens one: Ctrl+/ the shortcuts, Home's sound the writing and sound. */
  export type SettingsSection = "look" | "writing" | "text" | "copies" | "general" | "shortcuts";
</script>

<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import type { AmbienceName, ManuscriptFont, PageWidth, PaperMode, PaperSize, Prefs, ThemeName } from "$lib/prefs";
  import type { WritingLanguage } from "$lib/model";
  import type { UiKey } from "$lib/i18n";
  import { CREDITS } from "$lib/credits";
  import { EDITION, PROBLEMS_PAGE } from "$lib/edition";
  import type { KeySoundStyle } from "$lib/keySounds";
  import { ago, num, plural, size, t } from "$lib/ui.svelte";
  import { backupUsage, type BackupUsage } from "$lib/storage/backup";
  import { backupBookKey } from "$lib/storage/backupFile";
  import { LONG_PAGE_WORDS } from "$lib/chapters/page";
  import { goalFrom } from "$lib/editor/counts";
  import Modal from "./Modal.svelte";
  import RestoreGuide from "./RestoreGuide.svelte";
  import type { Restores } from "$lib/save/restores.svelte";

  let {
    prefs,
    message,
    onMessageSeen,
    projectId,
    projectLocation,
    projectLanguage,
    bookGoal = 0,
    dictionary,
    startSection = "look",
    onChange,
    onChooseFolder,
    onBackup,
    onMoveProject,
    onProjectLanguage,
    onBookGoal,
    onAddWord,
    onRemoveWord,
    onExport,
    onExportText,
    onCopyHtml,
    onPrint,
    restores,
    hasDeleted = false,
    onShowDeleted,
    onEarlierVersions,
    keptCount = 0,
    onRemoveKept = () => {},
    bookTitle = "",
    onChooseWordFolder,
    onUpdateWordCopy,
    onStopWordCopy,
    onAddExamples,
    examplesAdded = false,
    onAddLongBook,
    onOpenLink,
    longBookAdded = false,
    libraryFolder = "",
    onChooseLibraryFolder,
    insideLibrary = true,
    split = true,
    writingWords = 0,
    onSplit,
    projectTitle = "",
    wordCopyName = "",
    appVersion = "",
    updateVersion = "",
    updateCheck = "",
    updateCheckMessage = "",
    onCheckUpdate,
    onInstallUpdate,
    onClose,
  }: {
    prefs: Prefs;
    /** What the last button here did, or why it couldn't. */
    message: string;
    /** Another section opens, or Settings close: what was said has been read. */
    onMessageSeen: () => void;
    projectId: string;
    projectLocation: string;
    projectLanguage: WritingLanguage;
    /** The open book's word target; 0 means none. */
    bookGoal?: number;
    dictionary: { language: WritingLanguage; word: string }[];
    startSection?: SettingsSection;
    onChange: (patch: Partial<Prefs>) => void;
    onChooseFolder: () => void;
    onBackup: () => void;
    onMoveProject: () => void;
    onProjectLanguage: (language: WritingLanguage) => void;
    onBookGoal: (words: number) => void;
    onAddWord: (language: WritingLanguage, word: string) => void;
    onRemoveWord: (language: WritingLanguage, word: string) => void;
    onExport: () => void;
    onExportText: (kind: "markdown" | "plain") => void;
    onCopyHtml: () => void;
    onPrint: () => void;
    /** The way back to earlier work: the restore guide, backups and kept copies (restores.svelte.ts). */
    restores: Restores;
    /** The open project has writings in its Deleted folder. */
    hasDeleted?: boolean;
    /** Settings closes, and the library shows the Deleted folder open. */
    onShowDeleted: () => void;
    /** Settings closes, and Earlier versions opens. */
    onEarlierVersions: () => void;
    /** How many copies of writings deleted for good Pensieve keeps in its own folder; rescue copies aren't counted. */
    keptCount?: number;
    onRemoveKept?: () => void;
    bookTitle?: string;
    onChooseWordFolder: () => void;
    onUpdateWordCopy: () => void;
    onStopWordCopy: () => void;
    onAddExamples: () => void;
    /** The example books are already there, so the button puts them back as they were written. */
    examplesAdded?: boolean;
    onAddLongBook: () => void;
    /** A web page, in her browser. */
    onOpenLink: (href: string) => void;
    longBookAdded?: boolean;
    /** Where projects live, each in its own folder. */
    libraryFolder?: string;
    onChooseLibraryFolder: () => void;
    /** Whether the open project is in the library; one kept elsewhere can be moved in. */
    insideLibrary?: boolean;
    /** The open writing's "Split into chapters". */
    split?: boolean;
    /** The open writing's words: joining a long one into one page warns that typing will be slower. */
    writingWords?: number;
    /** Split into chapters (true) or join into one page (false). */
    onSplit: (split: boolean) => void;
    projectTitle?: string;
    /** The name the Word copy is written under. */
    wordCopyName?: string;
    /** The installed version, and a newer one found on GitHub Releases ("" when none). */
    appVersion?: string;
    updateVersion?: string;
    updateCheck?: "" | "checking" | "none" | "failed";
    updateCheckMessage?: string;
    onCheckUpdate: () => void;
    onInstallUpdate: () => void;
    onClose: () => void;
  } = $props();

  // Turning "Split into chapters" off joins the chapters, so it asks first.
  let joinAsked = $state(false);
  // Removing the kept copies asks first: they can't be brought back after that.
  let removeAsked = $state(false);
  // Resetting an example book puts what she wrote in it into Deleted, so it asks first (owner, 14 December).
  let resetAsked = $state<"examples" | "longBook" | null>(null);
  let creditsShown = $state(false);

  // In the order of the list on the left.
  const sections: { id: SettingsSection; key: UiKey }[] = [
    { id: "look", key: "appearance" },
    { id: "writing", key: "writingAndSound" },
    { id: "text", key: "thisWriting" },
    { id: "copies", key: "backup" },
    { id: "general", key: "general" },
    { id: "shortcuts", key: "shortcuts" },
  ];

  const themes: { id: ThemeName; key: UiKey }[] = [
    { id: "daylight", key: "themeDaylight" },
    { id: "dusk", key: "themeDusk" },
    { id: "candlelit", key: "themeCandlelit" },
    { id: "moonlit", key: "themeMoonlit" },
    { id: "forest", key: "themeForest" },
    { id: "sunset", key: "themeSunset" },
  ];

  const fonts: { id: ManuscriptFont; label: string; family: string; size: number }[] = [
    { id: "literata", label: "Literata", family: "var(--pv-font-manuscript)", size: 20 },
    { id: "garamond", label: "Garamond", family: "var(--pv-font-garamond)", size: 21 },
    { id: "typewriter", label: "Typewriter", family: "var(--pv-font-typewriter)", size: 18 },
  ];

  const widths: PageWidth[] = ["narrow", "book", "wide"];
  const papers: { id: PaperMode; key: UiKey }[] = [
    { id: "continuous", key: "paperContinuous" },
    { id: "pages", key: "paperPages" },
  ];
  const sizes: PaperSize[] = ["a4", "a5"];
  const sounds: { id: AmbienceName; key: UiKey }[] = [
    { id: "off", key: "soundQuiet" },
    { id: "rain", key: "soundRain" },
    { id: "fire", key: "soundFireplace" },
    { id: "cafe", key: "soundCafe" },
    { id: "piano", key: "soundPiano" },
  ];
  const keyStyles: { id: KeySoundStyle; key: UiKey }[] = [
    { id: "off", key: "keySoundsOff" },
    { id: "typewriter", key: "keySoundsTypewriter" },
    { id: "mechanical", key: "keySoundsMechanical" },
    { id: "soft", key: "keySoundsSoft" },
  ];

  /**
   * Every shortcut, as the keys are printed, each one tried in the app (ED-7). " / " parts keys that do
   * the same or go the other way. Ctrl+Shift+7 for a numbered list isn't here: on a Slovenian keyboard
   * that is Ctrl+/, this list.
   */
  const shortcutGroups: { key: UiKey; rows: [UiKey, string][] }[] = [
    {
      key: "shortcutsPage",
      rows: [
        ["bold", "Ctrl+B"],
        ["italic", "Ctrl+I"],
        ["underline", "Ctrl+U"],
        ["strikethrough", "Ctrl+Shift+S"],
        ["undo", "Ctrl+Z"],
        ["redo", "Ctrl+Y"],
        ["shortcutSave", "Ctrl+S"],
        ["shortcutPastePlain", "Ctrl+Shift+V"],
        ["shortcutLineBreak", "Shift+Enter"],
        ["bulletedList", "Ctrl+Shift+8"],
        ["shortcutListLevel", "Tab / Shift+Tab"],
        ["blockQuote", "Ctrl+Shift+B"],
        ["shortcutAlign", "Ctrl+L / E / R / J"],
        ["comment", "Ctrl+Alt+M"],
      ],
    },
    {
      key: "shortcutsFind",
      rows: [
        ["find", "Ctrl+F"],
        ["replace", "Ctrl+H"],
        ["shortcutFindStep", "Enter / Shift+Enter"],
        ["searchEverything", "Ctrl+Shift+F"],
      ],
    },
    {
      key: "shortcutsAnywhere",
      rows: [
        ["quickIdea", "Ctrl+Shift+N"],
        ["printPdf", "Ctrl+P"],
        ["shortcutThisList", "Ctrl+/"],
        ["shortcutEscape", "Esc"],
      ],
    },
    {
      key: "shortcutsLists",
      rows: [
        ["shortcutUpDown", "↑ / ↓"],
        ["shortcutFold", "→ / ←"],
        ["shortcutOpen", "Enter"],
        ["rename", "F2"],
        ["shortcutDelete", "Del"],
        ["shortcutMenu", "Shift+F10"],
        ["shortcutMoveChapter", "↑ / ↓"],
      ],
    },
  ];

  function widthLabel(width: PageWidth): string {
    if (width === "narrow") return t("widthNarrow");
    if (width === "wide") return t("widthWide");
    return t("widthBook");
  }

  let section = $state<SettingsSection>(untrack(() => startSection));
  let pane = $state<HTMLElement | undefined>(undefined);
  let wordFolderButton = $state<HTMLElement | undefined>(undefined);
  const heading = $derived(sections.find((item) => item.id === section)?.key ?? "settings");
  let dictionaryDraft = $state("");
  // The open writing's language, until she picks the other for a word. By way of its own value, which stays the
  // same as the writing is saved: every save makes the writing anew, and would put her pick back.
  const ownLanguage = $derived(projectLanguage);
  let dictionaryLanguage = $derived(ownLanguage);

  $effect(() => {
    section = startSection;
  });
  // A section opens at its top. What was said belongs where it was said: it goes as another section opens, or as
  // Settings close. What ends once they are closed (an export, say) is said in a notice (ST-12).
  let shown = untrack(() => section);
  $effect(() => {
    if (section === shown) return;
    shown = section;
    pane?.scrollTo(0, 0);
    untrack(onMessageSeen);
  });
  onDestroy(() => onMessageSeen());

  // Pensieve's backups in the backup folder (SV-15): read when the section shows, and again after a backup.
  let usage = $state<BackupUsage[] | null>(null);
  // The folder can't be read now (Google Drive isn't running, say), which isn't having no backups.
  let folderGone = $state(false);
  // The open project's own.
  const ownBackups = $derived(usage?.find((item) => item.key === backupBookKey(projectId)));
  const usageTotal = $derived({
    count: (usage ?? []).reduce((sum, item) => sum + item.count, 0),
    bytes: (usage ?? []).reduce((sum, item) => sum + item.bytes, 0),
  });
  $effect(() => {
    const folder = prefs.backupFolder;
    void message;
    if (section !== "copies" || !folder) {
      usage = null;
      folderGone = false;
      return;
    }
    let current = true;
    const show = (found: BackupUsage[] | null) => {
      if (!current) return;
      usage = found;
      folderGone = found === null;
    };
    backupUsage(folder).then(show, () => show(null));
    return () => {
      current = false;
    };
  });
</script>

<!-- The pieces every section is made of: a name with what it is for under it, a switch, a choice, a slider. -->
{#snippet words(name: string, note = "")}
  <span class="what">
    <span>{name}</span>
    {#if note}<span class="note">{note}</span>{/if}
  </span>
{/snippet}

<!-- A click on a switch's words turns it too. -->
{#snippet toggle(name: string, note: string, on: boolean, turn: () => void)}
  <label class="row">
    {@render words(name, note)}
    <button type="button" class="toggle" class:on role="switch" aria-checked={on} aria-label={name} onclick={turn}><span></span></button>
  </label>
{/snippet}

{#snippet choice<T extends string>(name: string, options: { id: T; label: string }[], chosen: T, choose: (id: T) => void)}
  <div class="segment" role="radiogroup" aria-label={name}>
    {#each options as option (option.id)}
      <button type="button" role="radio" aria-checked={chosen === option.id} class:on={chosen === option.id} onclick={() => choose(option.id)}>{option.label}</button>
    {/each}
  </div>
{/snippet}

{#snippet slider(name: string, shown: string, value: number, range: { min: number; max: number; step: number }, slide: (value: number) => void)}
  <label class="slider">
    <span>{name} <b>{shown}</b></span>
    <input
      type="range"
      min={range.min}
      max={range.max}
      step={range.step}
      {value}
      style:--pv-fill="{((value - range.min) / (range.max - range.min)) * 100}%"
      oninput={(event) => slide(Number(event.currentTarget.value))}
    />
  </label>
{/snippet}

<!-- A sound: which one, and how loud once there is one. -->
{#snippet sound<T extends string>(name: string, options: { id: T; key: UiKey }[], chosen: T, choose: (id: T) => void, loudness: string, volume: number, turn: (volume: number) => void)}
  <div class="row">
    <span>{name}</span>
    <span class="controls">
      {#if chosen !== "off"}
        <label class="volume">
          <input type="range" min="0" max="1" step="0.05" value={volume} aria-label={loudness} aria-valuetext={`${Math.round(volume * 100)} %`} style:--pv-fill="{volume * 100}%" oninput={(event) => turn(Number(event.currentTarget.value))} />
          <span>{Math.round(volume * 100)}</span>
        </label>
      {/if}
      <select aria-label={name} value={chosen} onchange={(event) => choose(event.currentTarget.value as T)}>
        {#each options as option (option.id)}
          <option value={option.id}>{t(option.key)}</option>
        {/each}
      </select>
    </span>
  </div>
{/snippet}

<!-- The question under an example book's row before it is reset: what she wrote there goes to Deleted. -->
{#snippet askReset(which: "examples" | "longBook", label: string, run: () => void)}
  {#if resetAsked === which}
    <div class="offer" role="alertdialog" aria-label={label}>
      <p>{t("resetSampleQuestion")}</p>
      <div class="actions">
        <button
          type="button"
          onclick={() => {
            resetAsked = null;
            run();
          }}>{label}</button
        >
        <button type="button" onclick={() => (resetAsked = null)}>{t("cancel")}</button>
      </div>
    </div>
  {/if}
{/snippet}

<!-- One setting each. A section, at the end, is only their order: a setting moves when its line does. -->
{#snippet manuscriptFont()}
  <div class="group">
    <p class="lab">{t("manuscriptFont")}</p>
    <div class="fonts">
      {#each fonts as font (font.id)}
        <button
          type="button"
          class="font"
          class:chosen={prefs.manuscriptFont === font.id}
          aria-pressed={prefs.manuscriptFont === font.id}
          onclick={() => onChange({ manuscriptFont: font.id })}
        >
          <span style:font-family={font.family} style:font-size="{font.size}px">Aa</span>
          <span class="font-name">{font.id === "typewriter" ? t("fontTypewriter") : font.label}</span>
        </button>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet page()}
  <div class="page-look">
    <!-- In points, as Word counts them: 12 pt is Word's usual size. -->
    {@render slider(t("textSize"), `${num(prefs.manuscriptPt)} pt`, prefs.manuscriptPt, { min: 10, max: 18, step: 0.5 }, (manuscriptPt) => onChange({ manuscriptPt }))}
    <!-- One page that never ends, or sheets of paper as they print. -->
    <div class="group">
      <p class="lab">{t("paper")}</p>
      {@render choice(t("paper"), papers.map((paper) => ({ id: paper.id, label: t(paper.key) })), prefs.paper, (paper) => onChange({ paper }))}
    </div>
    {#if prefs.paper === "pages"}
      <div class="group">
        <p class="lab">{t("paperSize")}</p>
        {@render choice(t("paperSize"), sizes.map((id) => ({ id, label: id.toUpperCase() })), prefs.paperSize, (paperSize) => onChange({ paperSize }))}
      </div>
    {:else}
      <div class="group">
        <p class="lab">{t("pageWidth")}</p>
        {@render choice(t("pageWidth"), widths.map((id) => ({ id, label: widthLabel(id) })), prefs.pageWidth, (pageWidth) => onChange({ pageWidth }))}
      </div>
    {/if}
  </div>
{/snippet}

{#snippet pomodoro()}
  <!-- The pomodoro in the floating bar: how long she writes, and how long the break is. -->
  <div class="group">
    <p class="lab">{t("pomodoro")}</p>
    <div class="split">
      {@render slider(t("pomodoroWriting"), `${prefs.pomodoroFocus} min`, prefs.pomodoroFocus, { min: 5, max: 90, step: 5 }, (pomodoroFocus) => onChange({ pomodoroFocus }))}
      {@render slider(t("pomodoroRest"), `${prefs.pomodoroBreak} min`, prefs.pomodoroBreak, { min: 1, max: 30, step: 1 }, (pomodoroBreak) => onChange({ pomodoroBreak }))}
    </div>
    <p class="hint">{t("pomodoroLengthHint")}</p>
  </div>
{/snippet}

{#snippet theme()}
  {#snippet mini(look: string, clip: string | undefined)}
    <!-- A small desk in the theme's own colours: a page with three lines, and in the dark themes the lamp glow. -->
    <span class="mini" data-theme={look} style:clip-path={clip}>
      <span class="glow"></span>
      <span class="page"><i></i><i></i><i class="short"></i></span>
    </span>
  {/snippet}
  <div class="group">
    <p class="lab">{t("theme")}</p>
    <div class="swatches">
      {#each themes as look (look.id)}
        <button type="button" class="swatch" aria-pressed={prefs.theme === look.id} onclick={() => onChange({ theme: look.id })}>
          <span class="preview">
            {#if look.id === "sunset"}
              {@render mini("daylight", undefined)}
              {@render mini("candlelit", "inset(0 0 0 50%)")}
            {:else}
              {@render mini(look.id, undefined)}
            {/if}
          </span>
          <span class:chosen={prefs.theme === look.id}>{t(look.key)}</span>
        </button>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet writingLanguage()}
  <div class="row">
    {@render words(t("projectLanguage"), t("projectLanguageHint"))}
    {@render choice(t("projectLanguage"), [{ id: "en", label: t("english") }, { id: "sl", label: t("slovenian") }], projectLanguage, onProjectLanguage)}
  </div>
{/snippet}

{#snippet splitting()}
  {@render toggle(t("splitChapters"), t("splitChaptersHint"), split, () => {
    if (split) joinAsked = true;
    else onSplit(true);
  })}
  {#if joinAsked}
    <div class="offer" role="alert">
      <p>{t("joinQuestion")}{#if writingWords > LONG_PAGE_WORDS}{" "}{t("joinLong", { words: plural("hasWords", writingWords) })}{/if}</p>
      <div class="actions">
        <button
          type="button"
          onclick={() => {
            joinAsked = false;
            onSplit(false);
          }}>{t("join")}</button
        >
        <button type="button" onclick={() => (joinAsked = false)}>{t("cancel")}</button>
      </div>
    </div>
  {/if}
{/snippet}

{#snippet target()}
  <div class="row">
    <span class="what">
      <label for="settings-book-goal">{t("bookGoal")}</label>
      <span class="note">{t("bookGoalHint")}</span>
    </span>
    <!-- Typed the Slovenian way too: "80.000" is eighty thousand words. -->
    <input id="settings-book-goal" class="number" type="text" inputmode="numeric" autocomplete="off" value={bookGoal} onchange={(event) => onBookGoal(goalFrom(event.currentTarget))} />
  </div>
{/snippet}

{#snippet personalWords()}
  <div class="row stack">
    {@render words(t("personalDictionary"), t("dictionaryHint"))}
    <form
      class="actions"
      onsubmit={(event) => {
        event.preventDefault();
        onAddWord(dictionaryLanguage, dictionaryDraft);
        dictionaryDraft = "";
      }}
    >
      <select bind:value={dictionaryLanguage} aria-label={t("dictionaryLanguage")}>
        <option value="en">{t("english")}</option>
        <option value="sl">{t("slovenian")}</option>
      </select>
      <input bind:value={dictionaryDraft} aria-label={t("wordToKeep")} placeholder={t("addAWord")} />
      <button type="submit">{t("add")}</button>
    </form>
    {#if dictionary.length > 0}
      <ul class="words">
        {#each dictionary as entry (`${entry.language}:${entry.word}`)}
          <li>
            {entry.word}
            <span class="tongue">{entry.language === "sl" ? "SL" : "EN"}</span>
            <button type="button" aria-label="{t('remove')}: {entry.word}" title={t("remove")} onclick={() => onRemoveWord(entry.language, entry.word)}>×</button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{/snippet}

{#snippet place()}
  <div class="row">
    <span class="what">
      <span>{t("projectPlace", { title: projectTitle || t("untitled") })}</span>
      <span class="path">{projectLocation}</span>
    </span>
    {#if !insideLibrary}
      <button type="button" class="action" onclick={onMoveProject}>{t("moveIntoLibrary")}</button>
    {/if}
  </div>
{/snippet}

<!-- The way back to earlier work, first in its section (owner, 14 December): it asks what she wants back. -->
{#snippet earlierWork()}
  <div class="row stack">
    <div class="row-head">
      {@render words(t("guideRow"), t("guideRowHint"))}
      {#if restores.step === "closed"}
        <button type="button" class="action" onclick={() => restores.start()}>{t("guideStart")}</button>
      {/if}
    </div>
    <RestoreGuide {restores} {hasDeleted} hasBackupFolder={!!prefs.backupFolder} {onShowDeleted} {onEarlierVersions} />
  </div>
{/snippet}

{#snippet backups()}
  <div class="row stack">
    <span class="what">
      <span>{t("backups")}</span>
      {#if !prefs.backupFolder}
        <span class="note">{t("backupHint")}</span>
      {:else}
        <span class="path">{prefs.backupFolder}</span>
        {#if folderGone}
          <span class="note problem">{t("backupFolderGone")}</span>
        {:else if prefs.lastBackupError}
          <span class="note problem">{t("backupFailedMessage", { message: prefs.lastBackupError })}</span>
        {/if}
        {#if (folderGone || prefs.lastBackupError) && prefs.lastBackupAt}
          <span class="note">{t("lastBackupWorked", { ago: ago(prefs.lastBackupAt) })}</span>
        {/if}
        {#if usage}
          <!-- When this project's last one was made, from the backups themselves: a backup skipped, as nothing had
               changed, or another project's, isn't one. -->
          <span class="note">
            {#if usage.length > 0}{ownBackups ? t("projectBackedUp", { ago: ago(ownBackups.newestAt) }) : t("projectNoBackup")}{/if}
            <span class="usage-total">
              {usage.length > 0
                ? t("backupsInFolder", { count: plural("backupCount", usageTotal.count), size: size(usageTotal.bytes) })
                : t("backupsNone")}
            </span>
          </span>
        {/if}
        {#if usage && usage.length > 1}
          <ul class="usage">
            {#each usage as item (item.key)}
              <li>{t("backupsOfProject", { title: item.title || t("untitled"), count: plural("backupCount", item.count), size: size(item.bytes) })}</li>
            {/each}
          </ul>
        {/if}
      {/if}
    </span>
    <div class="actions">
      <button type="button" onclick={onChooseFolder}>{t("chooseFolderEllipsis")}</button>
      {#if prefs.backupFolder}
        <button type="button" onclick={onBackup}>{t("backUpNow")}</button>
      {/if}
      <button type="button" onclick={() => void restores.showBackups()}>{t("restoreFromBackup")}</button>
    </div>
  </div>
{/snippet}

<!-- What Pensieve keeps in its own folder (ARCH-1, ARCH-5); one brought back is restored as a backup is, above.
     Bring one back is there with nothing counted too: rescue copies aren't, and this is the way to them by hand. -->
{#snippet kept()}
  <div class="row">
    {@render words(t("keptCopies"), `${t("keptCopiesHint")} ${keptCount > 0 ? plural("keptCount", keptCount) : t("keptNone")}.`)}
    <div class="actions">
      <button type="button" onclick={() => void restores.bringBackKept()}>{t("bringOneBack")}</button>
      {#if keptCount > 0}
        <button type="button" onclick={() => (removeAsked = true)}>{t("removeThem")}</button>
      {/if}
    </div>
  </div>
  {#if removeAsked && keptCount > 0}
    <div class="offer" role="alertdialog" aria-label={t("keptCopies")}>
      <p>{plural("removeKept", keptCount)}</p>
      <div class="actions">
        <button
          type="button"
          onclick={() => {
            removeAsked = false;
            onRemoveKept();
          }}>{t("remove")}</button
        >
        <button type="button" onclick={() => (removeAsked = false)}>{t("cancel")}</button>
      </div>
    </div>
  {/if}
{/snippet}

{#snippet exporting()}
  <div class="row stack">
    {@render words(t("exportRow", { title: bookTitle || t("untitled") }))}
    <div class="actions">
      <button type="button" onclick={onExport}>{t("exportWord")}</button>
      <button type="button" onclick={() => onExportText("markdown")}>{t("exportMarkdown")}</button>
      <button type="button" onclick={() => onExportText("plain")}>{t("exportPlain")}</button>
      <button type="button" onclick={onCopyHtml}>{t("copyHtml")}</button>
      <button type="button" onclick={onPrint}>{t("printPdf")}</button>
    </div>
  </div>
{/snippet}

<!-- One row with a folder and without, so the button pressed to choose it stays, and keeps the keyboard. -->
{#snippet wordCopy()}
  <div class="row" class:stack={!!prefs.wordCopyFolder}>
    <span class="what">
      <span>{t("wordCopy")}</span>
      <span class="note">{t(prefs.wordCopyFolder ? "wordCopyHint" : "wordCopyOffer", { file: wordCopyName || bookTitle || t("untitled") })}</span>
      {#if prefs.wordCopyFolder}
        <span class="path">{prefs.wordCopyFolder}</span>
        {#if prefs.wordCopyError}
          <span class="note problem" role="alert">{prefs.wordCopyError}</span>
        {:else if prefs.wordCopyAt}
          <span class="note">{t("updatedAgo", { ago: ago(prefs.wordCopyAt) })}</span>
        {/if}
      {/if}
    </span>
    <div class="actions">
      <button type="button" bind:this={wordFolderButton} onclick={onChooseWordFolder}>{t("chooseFolderEllipsis")}</button>
      {#if prefs.wordCopyFolder}
        <button type="button" onclick={onUpdateWordCopy}>{t("updateNow")}</button>
        <button
          type="button"
          onclick={() => {
            onStopWordCopy();
            wordFolderButton?.focus();
          }}>{t("stop")}</button
        >
      {/if}
    </div>
  </div>
{/snippet}

{#snippet interfaceLanguage()}
  <div class="row">
    <span>{t("interfaceLanguage")}</span>
    {@render choice(t("interfaceLanguage"), [{ id: "en", label: "English" }, { id: "sl", label: "Slovenščina" }], prefs.uiLanguage, (uiLanguage) => onChange({ uiLanguage }))}
  </div>
{/snippet}

{#snippet library()}
  <div class="row">
    <span class="what">
      <span>{t("libraryFolder")}</span>
      <span class="path">{libraryFolder}</span>
      <span class="note">{t("libraryFolderHint")}</span>
    </span>
    <button type="button" class="action" onclick={onChooseLibraryFolder}>{t("chooseFolderEllipsis")}</button>
  </div>
{/snippet}

<!-- The tutorial tips: on or off, and all of them again. -->
{#snippet tips()}
  <div class="row">
    <span class="what">
      <label for="settings-tips">{t("tipsRow")}</label>
      <span class="note">{t("tipsRowNote")}</span>
      <button type="button" class="link" onclick={() => onChange({ tips: true, tipsSeen: [] })}>{t("tipsAgain")}</button>
    </span>
    <button type="button" id="settings-tips" class="toggle" class:on={prefs.tips} role="switch" aria-checked={prefs.tips} aria-label={t("tipsRow")} onclick={() => onChange({ tips: !prefs.tips })}><span></span></button>
  </div>
{/snippet}

<!-- The long book times typing in a big one: at hand on Eva's laptop, but a link, out of her way; friends have no use for it. -->
{#snippet samples()}
  <div class="row">
    <span class="what">
      <span>{t("exampleBooks")}</span>
      <span class="note">{t("exampleBooksHint")}</span>
      {#if EDITION === "pensieve"}
        <span class="note"
          >{t("longBookHint")} · <button type="button" class="link" onclick={() => (longBookAdded ? (resetAsked = "longBook") : onAddLongBook())}
            >{longBookAdded ? t("resetLongBook") : t("addLongBook")}</button
          ></span
        >
      {/if}
    </span>
    <button type="button" class="action" onclick={() => (examplesAdded ? (resetAsked = "examples") : onAddExamples())}>
      {examplesAdded ? t("resetExampleBooks") : t("addExampleBooks")}
    </button>
  </div>
  {@render askReset("examples", t("resetExampleBooks"), onAddExamples)}
  {@render askReset("longBook", t("resetLongBook"), onAddLongBook)}
{/snippet}

<!-- Which Pensieve this is; a newer one also shows in the window bar by itself. With it, whose the sounds and fonts in
  it are and, in Hushed Tales, where a problem is reported (IMP-121). -->
{#snippet version()}
  <div class="row">
    <span class="what">
      <span>{t("appVersion", { version: appVersion || "…" })}</span>
      {#if updateVersion}
        <span class="note">{t("updateAvailable", { version: updateVersion })}</span>
      {:else if updateCheck === "checking"}
        <span class="note">{t("updateChecking")}</span>
      {:else if updateCheck === "none"}
        <span class="note">{t("updateNone")}</span>
      {:else if updateCheck === "failed"}
        <span class="note">{t("updateCheckFailed", { message: updateCheckMessage })}</span>
      {/if}
      <span class="note">
        {#if PROBLEMS_PAGE}
          <button type="button" class="link" onclick={() => onOpenLink(PROBLEMS_PAGE)}>{t("problemReport")}</button> ·
        {/if}
        <button type="button" class="link" aria-expanded={creditsShown} onclick={() => (creditsShown = !creditsShown)}>{t("credits")}</button>
      </span>
      {#if PROBLEMS_PAGE}
        <span class="note">{t("problemNote")}</span>
      {/if}
      {#if creditsShown}
        <ul class="note credits">
          {#each CREDITS as { what, whose, told } (what)}
            <li>{what.map((key) => t(key)).join(", ")}: {told ? t(told) : whose}</li>
          {/each}
        </ul>
      {/if}
    </span>
    {#if updateVersion}
      <button type="button" class="action" onclick={onInstallUpdate}>{t("updateNow")}</button>
    {:else}
      <button type="button" class="action" disabled={updateCheck === "checking"} onclick={onCheckUpdate}>{t("checkForUpdates")}</button>
    {/if}
  </div>
{/snippet}

{#snippet shortcutList()}
  <div class="keys">
    {#each shortcutGroups as group (group.key)}
      <div class="group">
        <p class="lab">{t(group.key)}</p>
        <div class="rows">
          {#each group.rows as [what, keys] (what)}
            <div class="row">
              <span>{t(what)}</span>
              <span class="combo">
                {#each keys.split(" / ") as alternative, at (at)}
                  {#if at > 0}<span class="or">/</span>{/if}
                  {#each alternative.split("+") as key, step (step)}
                    {#if step > 0}<span class="plus">+</span>{/if}<kbd>{key}</kbd>
                  {/each}
                {/each}
              </span>
            </div>
          {/each}
        </div>
      </div>
    {/each}
  </div>
{/snippet}

<Modal title={t("settings")} {onClose}>
  <div class="body">
    <nav>
      {#each sections as item (item.id)}
        <button type="button" class:active={section === item.id} class:apart={item.id === "shortcuts"} onclick={() => (section = item.id)}>{t(item.key)}</button>
      {/each}
      <span class="blob one" aria-hidden="true"></span>
      <span class="blob two" aria-hidden="true"></span>
    </nav>

    <div class="side">
      <!-- The shortcuts have nothing to press, so the list itself takes the keyboard, for the arrows and Page Down. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="pane" bind:this={pane} tabindex={section === "shortcuts" ? 0 : undefined}>
        <h2>{t(heading)}</h2>
        {#if section === "look"}
          {@render theme()}
          {@render manuscriptFont()}
          {@render page()}
          <div class="rows">
            {@render toggle(t("paperGrain"), "", prefs.grain, () => onChange({ grain: !prefs.grain }))}
            {@render toggle(t("gentleMode"), t("gentleModeNote"), prefs.gentle, () => onChange({ gentle: !prefs.gentle }))}
          </div>
        {:else if section === "writing"}
          <div class="rows">
            {@render toggle(t("smartTyping"), t("smartTypingNote"), prefs.smartTyping, () => onChange({ smartTyping: !prefs.smartTyping }))}
            {@render toggle(t("smoothTyping"), t("smoothTypingNote"), prefs.smoothTyping, () => onChange({ smoothTyping: !prefs.smoothTyping }))}
            {@render toggle(t("typewriterScrolling"), t("typewriterScrollingNote"), prefs.typewriter, () => onChange({ typewriter: !prefs.typewriter }))}
            {@render sound(t("backgroundSound"), sounds, prefs.ambience, (ambience) => onChange({ ambience }), t("volume"), prefs.ambienceVolume, (ambienceVolume) => onChange({ ambienceVolume }))}
            {@render sound(t("keySounds"), keyStyles, prefs.keySounds, (keySounds) => onChange({ keySounds }), t("keySoundsVolume"), prefs.keySoundVolume, (keySoundVolume) => onChange({ keySoundVolume }))}
          </div>
          {@render pomodoro()}
        {:else if section === "text"}
          <div class="group">
            <p class="lab">{t("writingNamed", { title: bookTitle || t("untitled") })}</p>
            <div class="rows">
              {@render writingLanguage()}
              {@render splitting()}
              {@render target()}
            </div>
          </div>
          <div class="group">
            <p class="lab">{t("projectNamed", { title: projectTitle || t("untitled") })}</p>
            <!-- Last, as it grows with every word of hers. -->
            <div class="rows">
              {@render personalWords()}
            </div>
          </div>
        {:else if section === "copies"}
          <div class="rows">
            {@render earlierWork()}
            {@render backups()}
            {@render kept()}
          </div>
          <div class="rows">
            {@render exporting()}
            {@render toggle(t("runningHeadRow"), "", prefs.runningHead, () => onChange({ runningHead: !prefs.runningHead }))}
            {@render wordCopy()}
          </div>
        {:else if section === "general"}
          <div class="rows">
            {@render interfaceLanguage()}
            {@render library()}
            {@render place()}
            {@render tips()}
            {@render samples()}
            {@render version()}
          </div>
        {:else}
          {@render shortcutList()}
        {/if}
      </div>
      <!-- What the last button did, whichever section it is in. -->
      {#if message}
        <p class="hint said" role="status">{message}</p>
      {/if}
    </div>
  </div>
</Modal>

<style>
  nav button:hover,
  .actions button:hover:not(:disabled),
  .action:hover:not(:disabled) {
    background: var(--pv-selected);
  }

  nav button:active,
  .actions button:active:not(:disabled),
  .action:active:not(:disabled) {
    background: var(--pv-pressed);
  }

  .body {
    flex: 1;
    display: flex;
    min-height: 0;
  }

  nav {
    position: relative;
    width: var(--pv-settings-nav-w);
    overflow: hidden;
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 16px 10px;
    border-right: 1px solid var(--pv-line);
    box-sizing: border-box;
  }

  nav button {
    position: relative;
    z-index: 1;
    border: 0;
    background: transparent;
    text-align: left;
    border-radius: var(--pv-radius-xs);
    padding: 7px 10px;
    color: var(--pv-text);
    font-size: var(--pv-text-base);
  }

  nav button.active {
    background: var(--pv-selected);
    font-weight: 600;
  }

  /* The shortcuts are a list to read, apart from what can be set. */
  nav button.apart {
    margin-top: 17px;
  }

  nav button.apart::before {
    content: "";
    position: absolute;
    left: 10px;
    right: 10px;
    top: -9px;
    border-top: 1px solid var(--pv-line);
  }

  .blob {
    position: absolute;
    border-radius: 50%;
    pointer-events: none;
  }

  .blob.one {
    left: -60px;
    bottom: -80px;
    width: 220px;
    height: 220px;
    background: var(--pv-decor-2);
    opacity: 0.5;
  }

  .blob.two {
    left: 120px;
    bottom: 70px;
    width: 44px;
    height: 44px;
    background: var(--pv-decor-1);
    opacity: 0.6;
  }

  .side {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  /* The scrollbar's room is always there, so the controls stay put from section to section. */
  .pane {
    flex: 1;
    overflow: auto;
    scrollbar-gutter: stable;
    padding: 22px 26px 28px 36px;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .pane:focus-visible {
    outline-offset: -3px;
  }

  /* A long section scrolls; nothing in it is squeezed to fit instead. */
  .pane > * {
    flex-shrink: 0;
  }

  .group,
  .keys {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .keys {
    gap: 22px;
  }

  h2 {
    margin: 0;
    font-family: var(--pv-font-heading);
    font-size: var(--pv-heading-xl);
    font-weight: 400;
  }

  .lab {
    margin: 0;
    font-size: var(--pv-text-md);
    font-weight: 600;
    color: var(--pv-text-muted);
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: flex-end;
  }

  /* Beside a name the words wrap, not the buttons. */
  .row > .actions {
    flex-shrink: 0;
  }

  .actions button:disabled,
  .action:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .swatches,
  .fonts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px 14px;
  }

  .swatch {
    display: flex;
    flex-direction: column;
    gap: 7px;
    border: 0;
    background: transparent;
    padding: 0;
    text-align: left;
    color: var(--pv-text);
    font-size: var(--pv-text-md);
  }

  /* Low enough for all of Appearance to show at once on a 1366×768 screen. */
  .preview {
    position: relative;
    display: block;
    height: 56px;
    border-radius: var(--pv-radius-sm);
    overflow: hidden;
  }

  .swatch[aria-pressed="true"] .preview {
    outline: 2px solid var(--pv-accent);
    outline-offset: 2px;
  }

  .swatch .chosen {
    font-weight: 600;
  }

  .mini {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: var(--pv-desk);
  }

  .mini .glow {
    position: absolute;
    left: 50%;
    top: 14px;
    width: 160px;
    height: 100px;
    transform: translateX(-50%);
    border-radius: 50%;
    background: radial-gradient(closest-side, var(--pv-glow), transparent);
  }

  .mini[data-theme="daylight"] .glow {
    display: none;
  }

  .mini .page {
    position: absolute;
    left: 50%;
    bottom: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 70px;
    height: 48px;
    padding: 10px;
    transform: translateX(-50%);
    background: var(--pv-paper);
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
  }

  .mini .page i {
    height: 2px;
    background: var(--pv-ink-rule);
  }

  .mini .page i.short {
    width: 70%;
  }

  .mini[data-theme="daylight"]::after {
    content: "";
    position: absolute;
    right: -20px;
    top: -20px;
    width: 60px;
    height: 60px;
    border-radius: 50%;
    background: var(--pv-decor-1);
  }

  /* Sunset: a lavender sky going apricot, and the sun low beside the page. */
  .mini[data-theme="dusk"] {
    background: linear-gradient(180deg, var(--pv-decor-2), var(--pv-desk) 70%);
  }

  .mini[data-theme="dusk"]::after {
    content: "";
    position: absolute;
    right: 14px;
    bottom: 12px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: linear-gradient(180deg, #ffd79a, #f08a5d);
  }

  /* Forest: morning light through leaves over the moss, and a leaf beside the page. */
  .mini[data-theme="forest"] {
    background: linear-gradient(180deg, var(--pv-decor-1), var(--pv-desk) 70%);
  }

  .mini[data-theme="forest"]::after {
    content: "";
    position: absolute;
    left: 14px;
    top: 12px;
    width: 22px;
    height: 22px;
    border-radius: 0 70% 0 70%;
    background: linear-gradient(135deg, #8cc06a, #3b7349);
  }

  .font {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    height: 46px;
    padding: 0 14px;
    border-radius: var(--pv-radius-sm);
    border: 1px solid var(--pv-line-strong);
    background: var(--pv-field);
    color: var(--pv-text);
    text-align: left;
  }

  .font.chosen {
    border: 1.5px solid var(--pv-accent);
  }

  .font-name {
    font-size: var(--pv-text-sm);
    color: var(--pv-text-subtle);
  }

  .split {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 28px;
    align-items: end;
  }

  /* The page: its text's size, and the paper beside it. */
  .page-look {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 18px 28px;
  }

  /* Its own width, so the paper stays under the pointer when the choice after it changes. */
  .page-look .slider {
    flex: 0 0 196px;
  }

  .slider {
    display: flex;
    flex-direction: column;
    gap: 14px;
    font-size: var(--pv-text-md);
  }

  .slider span {
    display: flex;
    justify-content: space-between;
    font-weight: 600;
    color: var(--pv-text-muted);
  }

  .slider b {
    font-weight: 400;
    color: var(--pv-text-subtle);
  }

  input[type="range"] {
    appearance: none;
    width: 100%;
    height: 16px;
    background: transparent;
    margin: 0;
  }

  input[type="range"]::-webkit-slider-runnable-track {
    height: 3px;
    background:
      linear-gradient(var(--pv-accent), var(--pv-accent)) 0 / var(--pv-fill, 50%) 100% no-repeat,
      var(--pv-divider);
  }

  input[type="range"]::-webkit-slider-thumb {
    appearance: none;
    width: 16px;
    height: 16px;
    margin-top: -6.5px;
    border-radius: 50%;
    background: #fff;
    border: 2px solid var(--pv-accent);
  }

  /* As wide as its choices, as the design's Segmented is. */
  .segment {
    display: flex;
    align-self: flex-start;
    width: fit-content;
    flex-shrink: 0;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-sm);
  }

  .row .segment {
    align-self: center;
  }

  .segment button {
    border: 0;
    background: transparent;
    color: var(--pv-text);
    padding: 5px 14px;
    font-size: var(--pv-text-md);
  }

  /* The ends are round themselves, so the ring around the one with the keyboard isn't cut off. */
  .segment button:first-child {
    border-radius: calc(var(--pv-radius-sm) - 1px) 0 0 calc(var(--pv-radius-sm) - 1px);
  }

  .segment button:last-child {
    border-radius: 0 calc(var(--pv-radius-sm) - 1px) calc(var(--pv-radius-sm) - 1px) 0;
  }

  .segment button:focus-visible {
    position: relative;
    z-index: 1;
  }

  .segment button.on {
    background: var(--pv-mark-bg);
    color: var(--pv-mark-fg);
    font-weight: 600;
  }

  .segment button:not(.on):hover {
    background: var(--pv-selected);
  }

  .segment button:not(.on):active {
    background: var(--pv-pressed);
  }

  .rows {
    border-top: 1px solid var(--pv-line);
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 11px 0;
    border-bottom: 1px solid var(--pv-line);
    font-size: var(--pv-text-base);
  }

  .rows > .row:last-child {
    border-bottom: 0;
  }

  /* A row's name, with what it is for, or its folder, under it. */
  .what {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .note {
    max-width: 62ch;
    color: var(--pv-text-subtle);
    font-size: var(--pv-text-sm);
    line-height: 1.45;
  }

  .credits {
    margin: 2px 0;
    padding: 0;
    list-style: none;
  }

  .credits li + li {
    margin-top: 3px;
  }

  /* A row with several buttons has them under its words. */
  .row.stack {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }

  .rows > .offer {
    margin: 2px 0 12px;
  }

  /* A stacked row's name and its one button, side by side as in a plain row. */
  .row-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  /* A sound's volume and its name, on the right of its row. */
  .controls {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    gap: 18px;
  }

  .controls select {
    width: 180px;
  }

  .volume {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 160px;
    color: var(--pv-text-subtle);
    font-size: var(--pv-text-md);
  }

  .volume span {
    min-width: 3ch;
    text-align: right;
  }

  .number {
    width: 110px;
    flex-shrink: 0;
    box-sizing: border-box;
  }

  .link {
    border: 0;
    background: transparent;
    padding: 0;
    color: var(--pv-accent);
    font-size: var(--pv-text-sm);
  }

  .link:hover {
    text-decoration: underline;
  }

  /* Shortcuts: what it does, and its keys as they are printed. */
  .keys .row {
    padding: 7px 0;
    font-size: var(--pv-text-md);
  }

  .combo {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    flex-shrink: 0;
    color: var(--pv-text-faint);
    font-size: 12px;
  }

  .or {
    margin: 0 4px;
  }

  kbd {
    min-width: 22px;
    box-sizing: border-box;
    padding: 1px 6px;
    border: 1px solid var(--pv-line-strong);
    border-bottom-width: 2px;
    border-radius: var(--pv-radius-xs);
    background: var(--pv-field);
    color: var(--pv-text);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    line-height: 17px;
    text-align: center;
  }

  /* The personal dictionary's words. */
  .words {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .words li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 3px 2px 10px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-pill);
    background: var(--pv-field);
    color: var(--pv-text);
    font-size: var(--pv-text-md);
  }

  .tongue {
    color: var(--pv-text-faint);
    font-size: 11px;
    font-weight: 600;
  }

  .words button {
    width: 20px;
    height: 20px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    padding: 0;
    color: var(--pv-text-subtle);
    line-height: 1;
  }

  .words button:hover {
    background: var(--pv-selected);
    color: var(--pv-text);
  }

  .toggle {
    flex-shrink: 0;
    width: 32px;
    height: 18px;
    border: 0;
    border-radius: var(--pv-radius-pill);
    background: var(--pv-line-strong);
    padding: 0;
    position: relative;
    transition: background-color var(--pv-dur) ease;
  }

  .toggle.on {
    background: var(--pv-success-solid);
  }

  .toggle span {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #fff;
    transform: translateX(0);
    transition: transform var(--pv-dur) var(--pv-ease);
  }

  .toggle.on span {
    transform: translateX(14px);
  }

  .controls select,
  .actions input,
  .actions select,
  .number {
    height: 32px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-xs);
    background: var(--pv-field);
    color: var(--pv-text);
    padding: 0 8px;
    font-weight: 400;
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

  .offer p {
    margin: 0;
  }

  .hint {
    margin: 0;
    color: var(--pv-text-subtle);
    font-size: var(--pv-text-md);
  }

  .problem {
    color: var(--pv-danger);
  }

  /* What a button just did, under the section, where it shows however far down she is. */
  .said {
    flex: none;
    padding: 10px 36px;
    border-top: 1px solid var(--pv-line);
    color: var(--pv-text);
    overflow-wrap: anywhere;
  }

  /* A folder or file, as it is on the disk. */
  .path {
    max-width: 100%;
    box-sizing: border-box;
    padding: 2px 8px;
    border: 1px solid var(--pv-line);
    border-radius: var(--pv-radius-xs);
    background: var(--pv-field);
    color: var(--pv-text-muted);
    font-size: var(--pv-text-sm);
    overflow-wrap: anywhere;
  }

  /* Each project's backups, under the folder's total (SV-15). */
  .usage {
    margin: 0;
    padding-left: 1.2em;
    color: var(--pv-text-subtle);
    font-size: var(--pv-text-sm);
    line-height: 1.45;
  }

  .actions button,
  .action {
    flex-shrink: 0;
    height: 32px;
    border: 1px solid var(--pv-line-strong);
    border-radius: var(--pv-radius-sm);
    background: var(--pv-field);
    color: var(--pv-text);
    padding: 0 12px;
  }
</style>
