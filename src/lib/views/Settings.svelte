<script lang="ts">
  import type { ManuscriptFont, PageWidth, PaperMode, PaperSize, Prefs, ThemeName } from "$lib/prefs";
  import type { WritingLanguage } from "$lib/model";
  import type { UiKey } from "$lib/i18n";
  import type { KeySoundStyle } from "$lib/keySounds";
  import { ago, num, plural, size, t } from "$lib/ui.svelte";
  import { backupUsage, type BackupUsage } from "$lib/storage/backup";
  import { LONG_PAGE_WORDS } from "$lib/chapters/page";
  import { goalFrom } from "$lib/editor/counts";
  import Modal from "./Modal.svelte";
  import RestoreGuide from "./RestoreGuide.svelte";
  import type { Restores } from "$lib/save/restores.svelte";

  let {
    prefs,
    backupMessage,
    projectLocation,
    projectLanguage,
    bookGoal = 0,
    dictionary,
    startSection = "Appearance",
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
    backupMessage: string;
    projectLocation: string;
    projectLanguage: WritingLanguage;
    /** The open book's word target; 0 means none. */
    bookGoal?: number;
    dictionary: { language: WritingLanguage; word: string }[];
    startSection?: Section;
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
    /** How many copies Pensieve keeps in its own folder: writings deleted for good, and rescue copies. */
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

  type Section = "General" | "Writing & goals" | "Appearance" | "Ambience" | "Backup & export" | "Language" | "Shortcuts";

  const sections: { id: Section; key: UiKey }[] = [
    { id: "General", key: "general" },
    { id: "Writing & goals", key: "goals" },
    { id: "Appearance", key: "appearance" },
    { id: "Ambience", key: "ambience" },
    { id: "Backup & export", key: "backup" },
    { id: "Language", key: "language" },
    { id: "Shortcuts", key: "shortcuts" },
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

  let section = $state<Section>("Appearance");
  let dictionaryDraft = $state("");
  let dictionaryLanguage = $state<WritingLanguage>("en");

  $effect(() => {
    section = startSection;
  });

  // Pensieve's backups in the backup folder (SV-15): read when the section shows, and again after a backup.
  let usage = $state<BackupUsage[] | null>(null);
  const usageTotal = $derived({
    count: (usage ?? []).reduce((sum, item) => sum + item.count, 0),
    bytes: (usage ?? []).reduce((sum, item) => sum + item.bytes, 0),
  });
  $effect(() => {
    const folder = prefs.backupFolder;
    void backupMessage;
    if (section !== "Backup & export" || !folder) {
      usage = null;
      return;
    }
    let current = true;
    backupUsage(folder).then(
      (found) => current && (usage = found),
      () => current && (usage = null),
    );
    return () => {
      current = false;
    };
  });
</script>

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

<Modal title={t("settings")} {onClose}>
    <div class="body">
      <nav>
        {#each sections as item (item.id)}
          <button type="button" class:active={section === item.id} onclick={() => (section = item.id)}>{t(item.key)}</button>
        {/each}
        <span class="blob one" aria-hidden="true"></span>
        <span class="blob two" aria-hidden="true"></span>
      </nav>

      <div class="pane">
        {#if section === "Appearance"}
          <h2>{t("appearance")}</h2>
          <p class="lab">{t("theme")}</p>
          {#snippet mini(theme: string, clip: string | undefined)}
            <!-- A small desk in the theme's own colours: a page with three lines, and in the dark themes the lamp glow. -->
            <span class="mini" data-theme={theme} style:clip-path={clip}>
              <span class="glow"></span>
              <span class="page"><i></i><i></i><i class="short"></i></span>
            </span>
          {/snippet}
          <div class="swatches">
            {#each themes as theme (theme.id)}
              <button
                type="button"
                class="swatch"
                aria-pressed={prefs.theme === theme.id}
                onclick={() => onChange({ theme: theme.id })}
              >
                <span class="preview">
                  {#if theme.id === "sunset"}
                    {@render mini("daylight", "inset(0 50% 0 0)")}
                    {@render mini("candlelit", "inset(0 0 0 50%)")}
                  {:else}
                    {@render mini(theme.id, undefined)}
                  {/if}
                </span>
                <span class:chosen={prefs.theme === theme.id}>{t(theme.key)}</span>
              </button>
            {/each}
          </div>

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

          <div class="split">
            <label class="slider">
              <!-- In points, as Word counts them: 12 pt is Word's usual size. -->
              <span>{t("textSize")} <b>{num(prefs.manuscriptPt)} pt</b></span>
              <input
                type="range"
                min="10"
                max="18"
                step="0.5"
                value={prefs.manuscriptPt}
                style:--pv-fill="{((prefs.manuscriptPt - 10) / 8) * 100}%"
                oninput={(event) =>
                  onChange({ manuscriptPt: Number((event.currentTarget as HTMLInputElement).value) })}
              />
            </label>
            <div>
              <!-- One page that never ends, or sheets of paper as they print. -->
              <p class="lab">{t("paper")}</p>
              <div class="segment" role="radiogroup" aria-label={t("paper")}>
                {#each papers as paper (paper.id)}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={prefs.paper === paper.id}
                    class:on={prefs.paper === paper.id}
                    onclick={() => onChange({ paper: paper.id })}
                  >
                    {t(paper.key)}
                  </button>
                {/each}
              </div>
            </div>
          </div>

          <div class="split">
            {#if prefs.paper === "pages"}
              <div>
                <p class="lab">{t("paperSize")}</p>
                <div class="segment" role="radiogroup" aria-label={t("paperSize")}>
                  {#each sizes as size (size)}
                    <button
                      type="button"
                      role="radio"
                      aria-checked={prefs.paperSize === size}
                      class:on={prefs.paperSize === size}
                      onclick={() => onChange({ paperSize: size })}
                    >
                      {size.toUpperCase()}
                    </button>
                  {/each}
                </div>
              </div>
            {:else}
              <div>
                <p class="lab">{t("pageWidth")}</p>
                <div class="segment" role="radiogroup" aria-label={t("pageWidth")}>
                  {#each widths as width (width)}
                    <button
                      type="button"
                      role="radio"
                      aria-checked={prefs.pageWidth === width}
                      class:on={prefs.pageWidth === width}
                      onclick={() => onChange({ pageWidth: width })}
                    >
                      {widthLabel(width)}
                    </button>
                  {/each}
                </div>
              </div>
            {/if}
          </div>

          <div class="rows">
            <div class="row">
              <span>{t("paperGrain")}</span>
              <button type="button" class="toggle" class:on={prefs.grain} role="switch" aria-checked={prefs.grain} aria-label={t("paperGrain")} onclick={() => onChange({ grain: !prefs.grain })}>
                <span></span>
              </button>
            </div>
            <div class="row">
              <span>{t("runningHeadRow")}</span>
              <button type="button" class="toggle" class:on={prefs.runningHead} role="switch" aria-checked={prefs.runningHead} aria-label={t("runningHead")} onclick={() => onChange({ runningHead: !prefs.runningHead })}>
                <span></span>
              </button>
            </div>
            <div class="row">
              <span>{t("typewriterScrolling")} <em>· {t("typewriterScrollingNote")}</em></span>
              <button type="button" class="toggle" class:on={prefs.typewriter} role="switch" aria-checked={prefs.typewriter} aria-label={t("typewriterScrolling")} onclick={() => onChange({ typewriter: !prefs.typewriter })}>
                <span></span>
              </button>
            </div>
            <div class="row">
              <span>{t("smartTyping")} <em>· {t("smartTypingNote")}</em></span>
              <button type="button" class="toggle" class:on={prefs.smartTyping} role="switch" aria-checked={prefs.smartTyping} aria-label={t("smartTyping")} onclick={() => onChange({ smartTyping: !prefs.smartTyping })}>
                <span></span>
              </button>
            </div>
            <div class="row last">
              <span>{t("smoothTyping")} <em>· {t("smoothTypingNote")}</em></span>
              <button type="button" class="toggle" class:on={prefs.smoothTyping} role="switch" aria-checked={prefs.smoothTyping} aria-label={t("smoothTyping")} onclick={() => onChange({ smoothTyping: !prefs.smoothTyping })}>
                <span></span>
              </button>
            </div>
          </div>
        {:else if section === "General"}
          <h2>{t("general")}</h2>
          <div class="rows">
            <div class="row">
              <span class="what">
                <span>{t("libraryFolder")}</span>
                <span class="path">{libraryFolder}</span>
                <span class="note">{t("libraryFolderHint")}</span>
              </span>
              <button type="button" class="action" onclick={onChooseLibraryFolder}>{t("chooseFolderEllipsis")}</button>
            </div>
            <div class="row">
              <span>{t("interfaceLanguage")}</span>
              <div class="segment" role="radiogroup" aria-label={t("interfaceLanguage")}>
                <button type="button" role="radio" aria-checked={prefs.uiLanguage === "en"} class:on={prefs.uiLanguage === "en"} onclick={() => onChange({ uiLanguage: "en" })}>English</button>
                <button type="button" role="radio" aria-checked={prefs.uiLanguage === "sl"} class:on={prefs.uiLanguage === "sl"} onclick={() => onChange({ uiLanguage: "sl" })}>Slovenščina</button>
              </div>
            </div>
            <div class="row">
              <span>{t("gentleMode")} <em>· {t("gentleModeNote")}</em></span>
              <button type="button" class="toggle" class:on={prefs.gentle} role="switch" aria-checked={prefs.gentle} aria-label={t("gentleMode")} onclick={() => onChange({ gentle: !prefs.gentle })}>
                <span></span>
              </button>
            </div>
            <!-- The tutorial tips: on or off, and all of them again. -->
            <div class="row">
              <span class="what">
                <span>{t("tipsRow")} <em>· {t("tipsRowNote")}</em></span>
                <button type="button" class="link" onclick={() => onChange({ tips: true, tipsSeen: [] })}>{t("tipsAgain")}</button>
              </span>
              <button type="button" class="toggle" class:on={prefs.tips} role="switch" aria-checked={prefs.tips} aria-label={t("tipsRow")} onclick={() => onChange({ tips: !prefs.tips })}>
                <span></span>
              </button>
            </div>
            <div class="row">
              <span class="what">
                <span>{t("exampleBooks")}</span>
                <span class="note">{t("exampleBooksHint")}</span>
              </span>
              <button type="button" class="action" onclick={() => (examplesAdded ? (resetAsked = "examples") : onAddExamples())}>
                {examplesAdded ? t("resetExampleBooks") : t("addExampleBooks")}
              </button>
            </div>
            {@render askReset("examples", t("resetExampleBooks"), onAddExamples)}
            <div class="row">
              <span class="what">
                <span>{t("longBook")}</span>
                <span class="note">{t("longBookHint")}</span>
              </span>
              <button type="button" class="action" onclick={() => (longBookAdded ? (resetAsked = "longBook") : onAddLongBook())}>
                {longBookAdded ? t("resetLongBook") : t("addLongBook")}
              </button>
            </div>
            {@render askReset("longBook", t("resetLongBook"), onAddLongBook)}
            <!-- Which Pensieve this is; a newer one also shows in the window bar by itself. -->
            <div class="row last">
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
              </span>
              {#if updateVersion}
                <button type="button" class="action" onclick={onInstallUpdate}>{t("updateNow")}</button>
              {:else}
                <button type="button" class="action" disabled={updateCheck === "checking"} onclick={onCheckUpdate}>{t("checkForUpdates")}</button>
              {/if}
            </div>
          </div>
          {#if backupMessage}
            <p class="hint">{backupMessage}</p>
          {/if}
        {:else if section === "Writing & goals"}
          <h2>{t("goals")}</h2>
          <div class="rows">
            <div class="row">
              <span class="what">
                <span>{t("splitChapters")} <em>· {bookTitle}</em></span>
                <span class="note">{t("splitChaptersHint")}</span>
              </span>
              <button
                type="button"
                class="toggle"
                class:on={split}
                role="switch"
                aria-checked={split}
                aria-label={t("splitChapters")}
                onclick={() => {
                  if (split) joinAsked = true;
                  else onSplit(true);
                }}
              >
                <span></span>
              </button>
            </div>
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
            <div class="row last">
              <span class="what">
                <label for="settings-book-goal">{t("bookGoal")}</label>
                <span class="note">{t("bookGoalHint")}</span>
              </span>
              <!-- Typed the Slovenian way too: "80.000" is eighty thousand words. -->
              <input id="settings-book-goal" class="number" type="text" inputmode="numeric" autocomplete="off" value={bookGoal} onchange={(event) => onBookGoal(goalFrom(event.currentTarget))} />
            </div>
          </div>
          <!-- The pomodoro in the floating bar: how long she writes, and how long the break is. -->
          <p class="lab">{t("pomodoro")}</p>
          <div class="split">
            <label class="slider">
              <span>{t("pomodoroWriting")} <b>{prefs.pomodoroFocus} min</b></span>
              <input
                type="range"
                min="5"
                max="90"
                step="5"
                value={prefs.pomodoroFocus}
                style:--pv-fill="{((prefs.pomodoroFocus - 5) / 85) * 100}%"
                oninput={(event) => onChange({ pomodoroFocus: Number((event.currentTarget as HTMLInputElement).value) })}
              />
            </label>
            <label class="slider">
              <span>{t("pomodoroRest")} <b>{prefs.pomodoroBreak} min</b></span>
              <input
                type="range"
                min="1"
                max="30"
                step="1"
                value={prefs.pomodoroBreak}
                style:--pv-fill="{((prefs.pomodoroBreak - 1) / 29) * 100}%"
                oninput={(event) => onChange({ pomodoroBreak: Number((event.currentTarget as HTMLInputElement).value) })}
              />
            </label>
          </div>
          <p class="hint">{t("pomodoroLengthHint")}</p>
        {:else if section === "Ambience"}
          <h2>{t("ambience")}</h2>
          <div class="split">
            <label class="field">
              {t("sound")}
              <select
                value={prefs.ambience}
                onchange={(event) =>
                  onChange({ ambience: (event.currentTarget as HTMLSelectElement).value as Prefs["ambience"] })}
              >
                <option value="off">{t("soundOff")}</option>
                <option value="rain">{t("soundRain")}</option>
                <option value="fire">{t("soundFireplace")}</option>
                <option value="cafe">{t("soundCafe")}</option>
                <option value="piano">{t("soundPiano")}</option>
              </select>
            </label>
            <label class="slider">
              <span>{t("volume")} <b>{Math.round(prefs.ambienceVolume * 100)}</b></span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={prefs.ambienceVolume}
                style:--pv-fill="{prefs.ambienceVolume * 100}%"
                oninput={(event) =>
                  onChange({ ambienceVolume: Number((event.currentTarget as HTMLInputElement).value) })}
              />
            </label>
          </div>
          <!-- Keys that sound as she types on the page. -->
          <div class="group">
            <p class="lab">{t("keySounds")}</p>
            <div class="segment" role="radiogroup" aria-label={t("keySounds")}>
              {#each keyStyles as style (style.id)}
                <button type="button" role="radio" aria-checked={prefs.keySounds === style.id} class:on={prefs.keySounds === style.id} onclick={() => onChange({ keySounds: style.id })}>
                  {t(style.key)}
                </button>
              {/each}
            </div>
          </div>
          {#if prefs.keySounds !== "off"}
            <div class="split">
              <label class="slider">
                <span>{t("keySoundsVolume")} <b>{Math.round(prefs.keySoundVolume * 100)}</b></span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={prefs.keySoundVolume}
                  style:--pv-fill="{prefs.keySoundVolume * 100}%"
                  oninput={(event) => onChange({ keySoundVolume: Number((event.currentTarget as HTMLInputElement).value) })}
                />
              </label>
            </div>
          {/if}
        {:else if section === "Backup & export"}
          <h2>{t("backup")}</h2>
          <p class="hint">{t("backupHint")}</p>
          <div class="rows">
            <!-- The way back to earlier work, first (owner, 14 December): it asks what she wants back. -->
            <div class="row stack">
              <div class="row-head">
                <span class="what">
                  <span>{t("guideRow")}</span>
                  <span class="note">{t("guideRowHint")}</span>
                </span>
                {#if restores.step === "closed"}
                  <button type="button" class="action" onclick={() => restores.start()}>{t("guideStart")}</button>
                {/if}
              </div>
              <RestoreGuide
                {restores}
                {hasDeleted}
                hasBackupFolder={!!prefs.backupFolder}
                {onShowDeleted}
                {onEarlierVersions}
              />
            </div>
            <div class="row">
              <span class="what">
                {#if projectTitle}<span>{projectTitle}</span>{/if}
                <span class="path">{projectLocation || t("appFolder")}</span>
              </span>
              {#if !insideLibrary}
                <button type="button" class="action" onclick={onMoveProject}>{t("moveIntoLibrary")}</button>
              {/if}
            </div>
            <div class="row stack">
              <span class="what">
                <span>{t("backups")}</span>
                <span class="path" class:none={!prefs.backupFolder}>{prefs.backupFolder || t("noBackupFolder")}</span>
                {#if prefs.backupFolder && usage}
                  <span class="note usage-total">
                    {usage.length > 0
                      ? t("backupsInFolder", { count: plural("backupCount", usageTotal.count), size: size(usageTotal.bytes) })
                      : t("backupsNone")}
                  </span>
                  {#if usage.length > 1}
                    <ul class="usage">
                      {#each usage as item (item.key)}
                        <li>{t("backupsOfProject", { title: item.title || t("untitled"), count: plural("backupCount", item.count), size: size(item.bytes) })}</li>
                      {/each}
                    </ul>
                  {/if}
                {/if}
              </span>
              <div class="actions">
                <button type="button" onclick={onChooseFolder}>{t("chooseFolder")}</button>
                <button type="button" onclick={onBackup} disabled={!prefs.backupFolder}>{t("backUpNow")}</button>
                <button type="button" onclick={() => void restores.showBackups()}>{t("restoreFromBackup")}</button>
              </div>
            </div>
            <!-- What Pensieve keeps in its own folder (ARCH-1, ARCH-5); one brought back is restored as a backup is, above. -->
            <div class="row stack">
              <span class="what">
                <span>{t("keptCopies")}</span>
                <span class="note">{t("keptCopiesHint")}</span>
                <span class="path" class:none={keptCount === 0}>{keptCount > 0 ? plural("keptCount", keptCount) : t("keptNone")}</span>
              </span>
              <div class="actions">
                <button type="button" onclick={() => void restores.bringBackKept()}>{t("bringOneBack")}</button>
                <button type="button" onclick={() => (removeAsked = true)} disabled={keptCount === 0}>{t("removeThem")}</button>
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
            </div>
            <div class="row stack">
              <span class="what">
                <span>{t("wordCopy")}</span>
                <span class="note">{t("wordCopyHint", { file: wordCopyName || bookTitle || t("untitled") })}</span>
                <span class="path" class:none={!prefs.wordCopyFolder}>{prefs.wordCopyFolder || t("noWordCopyFolder")}</span>
              </span>
              <div class="actions">
                <button type="button" onclick={onChooseWordFolder}>{t("chooseFolderEllipsis")}</button>
                <button type="button" onclick={onUpdateWordCopy} disabled={!prefs.wordCopyFolder}>{t("updateNow")}</button>
                {#if prefs.wordCopyFolder}
                  <button type="button" onclick={onStopWordCopy}>{t("stop")}</button>
                {/if}
              </div>
              {#if prefs.wordCopyFolder && prefs.wordCopyError}
                <p class="hint problem" role="alert">{prefs.wordCopyError}</p>
              {:else if prefs.wordCopyFolder && prefs.wordCopyAt}
                <p class="hint">{t("updatedAgo", { ago: ago(prefs.wordCopyAt) })}</p>
              {/if}
            </div>
            <div class="row stack last">
              <span>{t("exportRow")}</span>
              <div class="actions">
                <button type="button" onclick={onExport}>{t("exportWord")}</button>
                <button type="button" onclick={() => onExportText("markdown")}>{t("exportMarkdown")}</button>
                <button type="button" onclick={() => onExportText("plain")}>{t("exportPlain")}</button>
                <button type="button" onclick={onCopyHtml}>{t("copyHtml")}</button>
                <button type="button" onclick={onPrint}>{t("printPdf")}</button>
              </div>
            </div>
          </div>
          {#if backupMessage}
            <p class="hint" role="status">{backupMessage}</p>
          {/if}
        {:else if section === "Language"}
          <h2>{t("language")}</h2>
          <div class="rows">
            <div class="row">
              <span class="what">
                <span>{t("projectLanguage")}</span>
                <span class="note">{t("projectLanguageHint")}</span>
              </span>
              <div class="segment" role="radiogroup" aria-label={t("projectLanguage")}>
                <button type="button" role="radio" aria-checked={projectLanguage === "en"} class:on={projectLanguage === "en"} onclick={() => onProjectLanguage("en")}>{t("english")}</button>
                <button type="button" role="radio" aria-checked={projectLanguage === "sl"} class:on={projectLanguage === "sl"} onclick={() => onProjectLanguage("sl")}>{t("slovenian")}</button>
              </div>
            </div>
            <div class="row stack last">
              <span class="what">
                <span>{t("personalDictionary")}</span>
                <span class="note">{t("dictionaryHint")}</span>
              </span>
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
          </div>
        {:else if section === "Shortcuts"}
          <h2>{t("shortcuts")}</h2>
          <div class="keys">
            {#each shortcutGroups as group (group.key)}
              <div class="group">
                <p class="lab">{t(group.key)}</p>
                <div class="rows">
                  {#each group.rows as [what, keys], index (what)}
                    <div class="row" class:last={index === group.rows.length - 1}>
                      <span>{t(what)}</span>
                      <span class="combo">
                        {#each keys.split(" / ") as choice, at (at)}
                          {#if at > 0}<span class="or">/</span>{/if}
                          {#each choice.split("+") as key, step (step)}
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

  .pane {
    flex: 1;
    overflow: auto;
    padding: 22px 36px 28px;
    display: flex;
    flex-direction: column;
    gap: 18px;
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
  }

  .swatches,
  .fonts,
  .split,
  .actions {
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    align-items: flex-end;
  }

  .actions {
    gap: 8px;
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

  .preview {
    position: relative;
    display: block;
    width: 150px;
    height: 90px;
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
    top: 30px;
    width: 160px;
    height: 120px;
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
    height: 72px;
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
    right: 12px;
    bottom: 22px;
    width: 30px;
    height: 30px;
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
    top: 14px;
    width: 24px;
    height: 24px;
    border-radius: 0 70% 0 70%;
    background: linear-gradient(135deg, #8cc06a, #3b7349);
  }

  .fonts {
    gap: 8px;
  }

  .font {
    width: 120px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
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

  .slider {
    display: flex;
    flex-direction: column;
    gap: 10px;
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

  .slider input,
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
    overflow: hidden;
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

  .row.last {
    border-bottom: 0;
  }

  /* A row's name, with what it is for, or its folder, under it. */
  .what {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    min-width: 0;
  }

  .note {
    max-width: 62ch;
    color: var(--pv-text-subtle);
    font-size: var(--pv-text-sm);
    line-height: 1.45;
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

  em {
    color: var(--pv-text-faint);
    font-style: normal;
    font-size: 12px;
  }

  .toggle {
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

  .field {
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: var(--pv-text-md);
    font-weight: 600;
    color: var(--pv-text-muted);
  }

  .field select,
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

  .problem {
    color: var(--pv-danger);
  }

  .hint {
    margin: 0;
    color: var(--pv-text-subtle);
    font-size: var(--pv-text-md);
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

  .path.none {
    border-color: transparent;
    background: transparent;
    padding: 0;
    color: var(--pv-text-faint);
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
