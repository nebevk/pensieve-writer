# Backlog

What is still open: gaps against the design system (`design-system/`), suggested improvements, and checks
to do by hand on Eva's laptop. Last reviewed 24 December 2026. What the app does is in
[requirements.md](requirements.md); finished items are in the git history (the old `design-gaps.md` and
`improvements.md`).

Each item keeps its ID so it can be asked for by name; a new one gets the next free number.
**Priority:** P1 can lose her text, P2 is noticeable, P3 is polish.

## Open items

| ID | What | Status | Pri |
|----|------|--------|-----|
| **IMP-10** Speed on the real laptop | Time typing in a chapter of the long test book on her laptop, in Candlelit with the sparks on, with the panel open and a note pinned; time the start with that book open, and type at the very end of a chapter on sheets too (the checks' Edge, drawing without a GPU, shows frames seconds late there; with a GPU it doesn't). The typing check (processor slowed four times) gave 48 ms from key to paint, the median, and 72 ms for 19 keys in 20 (ARCH-11, 16 October); 24 and 40 ms on 19 October, after the typing fixes; this confirms it on the hardware that matters (Windows 10, 8 GB of memory), and decides ARCH-7 and the rest of ARCH-24 | Open | P2 |
| **WIN-1** One window bar | The app draws its own window bar (Windows' is off). Check it in the desktop window: dragging, a double-click to maximise, the three buttons, and resizing from the edges | Check | P2 |
| **IMP-28** Split `+page.svelte` | Find and replace, earlier versions, updates, the folder backup, the Word copy and a project's writings (`writingActions`: made, renamed, deleted and put back, split or joined, put in order, a file brought in as one) have their own modules, and what a folder's move or a project's leaving does to the settings is a tested function, and the open project and every switch to another are the session's (`session.svelte.ts`, ARCH-12). On 20 October the rest of what the page did for its windows and the library left it, each with tests of its own: the library on disk, its folder chosen, a project moved into it, its folders and projects made, renamed, moved and deleted, and her files opened (`libraryDisk.ts`); notes made, renamed, moved, copied and deleted from the tree (the notes store); Settings' exports (`exports.ts`), her personal words (`personalWords.svelte.ts`), backups and kept copies (`restores.svelte.ts`) and the samples (`sampleProjects.ts`); every project read for the search and the Ideas tab, which were two copies (`everyProject.ts`); and documents coming in (`documents.ts`). Settings' exports and dictionary have a browser check now (`settings-work-check.mjs`), which found Settings listing the first project's words after another opened. 3,971 lines then, about 3,440 now: about 2,260 of script, 680 of markup and 490 of styles. Left: the chapters on the page (split, joined, added, deleted, a heading's place) and the editor's wiring, which are the page itself; Zen is one small function and stays | Partial | P3 |
| **IMP-29** Hushed Tales, the version for friends | The owner would like a copy to send to friends (20 October). Decided on 21 October: it is **Hushed Tales**, the same app built a second way (one code base, the edition chosen when it is built). What is Eva's goes: Home's Bible verses give way to uplifting quotes about writing, by authors whose works are free of copyright, each checked against its source, in English and Slovenian; Home greets without a name; and Pensieve, a Harry Potter word, gives way to its own name in the window, the installer, the texts and Word's styles (in Slovenian the name is never declined: "aplikacije Hushed Tales" where Pensieve took an ending). It is an app of its own beside hers: its own identifier, so the two never share settings, files or a library folder (Documents\Hushed Tales), and updates like hers from releases of its own, in a GitHub repository of its own. Without a paid certificate, Windows warns them before the first install. Left as Pensieve: the project files' name, `pensieve.db`, and the backups' `pensieve-`, which both versions read. Built on 21 October: the edition (`VITE_EDITION=hushed` and `src-tauri/tauri.hushed.conf.json`, its program `hushed-tales.exe`), its name in every text and on the installer's picture (`scripts/brand-images.mjs`), 37 quotes about writing, and `npm run release -- --edition hushed` ([releasing.md](releasing.md)); the browser check `npm run test:browser -- --hushed` finds no Pensieve in it, in either language. Published on 21 October: Hushed Tales 0.5.6, from Pensieve 0.5.6, in the public repository `nebevk/hushed-tales` (its README says how to install it, in Slovenian and English); for friends, https://github.com/nebevk/hushed-tales/releases/latest. Checked from outside: its latest.json, the installer byte for byte and its signature. Check it on a friend's computer, without Pensieve: Windows' warning before the first install, the first start in Slovenian with the welcome, and the next version arriving as an update | Check | P3 |
| **AT-11** Vrt zgodb, the garden | Waiting for the art: the eight plant stages first, then the five backdrops and the keepsakes, as [garden-concept.md](garden-concept.md) describes; then it is built | Open | P2 |
| **LOOK-4** A design pass | The design system doesn't draw these yet, so they were built in the app's own way: the library tree, Outline, Book, footnotes, comments, the Earlier versions window, the notes and to-dos panel, the selection bar, the pomodoro, error states, and Home in the dark themes. Settings other than Appearance follow its rows (14 October): a name, what it is for under it, its control on the right | Open | P3 |

Requirements marked *Not started* (VW-5, SV-10, SV-12, AT-7, tables in ED-12, scenes in CH-5) wait
until the owner asks for them.

## Architecture code review

A review of the whole app on 14 October 2026, in three read-only passes: data safety, the typing path and
the code's structure. Each finding was then checked in the code. Nothing was profiled or run. The plan made
from it, with the fixes in order, is [review-plan.md](review-plan.md). ARCH-2, 3, 10, 16 and 17 are done
(15 October, in 0.5.1), ARCH-1 and ARCH-5 later that day, ARCH-15, 20, 21 and 22 on 16 October (0.5.2), and ARCH-6,
18, 23, 14 and 11 after it, ARCH-9, 8, 12 and 13 on 18 October, and ARCH-4 and 19 on 19 October; they are in the git history.

**Verdict:** the architecture stays. A thin Rust side, one SQLite file per project, the editor loaded after
Home and one queue for every database call suit one writer on an older laptop; nothing in the stack needs
replacing. What needs work is a few paths, listed below.

**Already sound, keep it:**

- **Saving:** WAL with full sync, so "Saved" means the text is on disk. A failed save keeps the text, says
  so and tries again.
- **Copies before anything risky:** a snapshot before every destructive edit, hourly and daily snapshots, a
  `VACUUM INTO` copy before a schema upgrade, backups written to a temporary file and then renamed, and
  deleted projects sent to the Recycle Bin.
- **The editor kept apart:** the chapter's JSON is read only when it saves, the word count waits for a
  pause, find and repetition marks cover only what is on screen, and no key calls Rust.
- **Loading:** TipTap, `docx` and `mammoth` load when first needed.
- **The code:** no import cycles, SQL only in `src/lib/storage/`, and a missing Slovenian string fails the
  type check.

| ID | What | Status | Pri |
|----|------|--------|-----|
| **ARCH-7** Save only what changed | Every 2-second pause sends the whole book to the file again. Since 16 October `writing` in `+page.svelte` is `$state.raw` (its updates already replaced it), so a save turns plain objects into JSON instead of walking Svelte's proxies: on the long test book, with the processor slowed four times, a save's own work went from 194 ms to 38 ms, and keys meeting a save are no slower than the rest. Since 19 October every chapter goes in one statement, with one sync to the disk (ARCH-4). Left: write only the chapters that changed. Each save still sends every chapter and rewrites it in the file, about 2 MB at every pause on a 150,000-word book, which costs the disk, not typing. Waits for the laptop's timings (IMP-10; owner, 19 October): if saves cost her something there, storage remembers what it last wrote for each chapter of the open file and sends only the rows that differ, compared byte for byte and never guessed by the page, its memory dropped whenever anything else writes chapters, at every switch and after a failed save; a chapter split by a heading changes both, so both still go in one statement | Waits | P3 |
| **ARCH-24** Every key's own work | The typing check (ARCH-11) showed a key typed in a burst in 48 ms, the median, with the processor slowed four times, where a bare editable box shows one in 16 ms, and the short welcome page as slow as the long book: work done for every key, not for the book's size. Most of it was smooth typing's ink: a veil sized to each letter and a new animation started for it on every key. Since 16 October each veil keeps one size and one animation, started again for each letter, and the caret measures before it draws: the same look, the middle key 48 → 40 ms, 19 in 20 72 → 56–64 ms. Left on each key, at that speed: ProseMirror's own handling, about 6 ms spread thin (scrolling to the cursor is the largest part, under 1 ms), and Svelte's updates, about 3 ms (the Ribbon's summary 1 ms). The work at a pause and the save were made smaller after it (ARCH-9, ARCH-7, 16 to 18 October). On 19 October the middle key took 24 ms with smooth typing on or off; what it still costs is the tail, and that is its ink: with it, 7 to 11 keys of 264 in a burst over 40 ms and 19 in 20 within 40 ms; without it (the caret still gliding), none over 40 and 19 in 20 within 32 ms. The browser runs each veil's animation by itself; the cost is starting one for every letter, a frame and a restyle on the page's thread at each start and end (traced). The caret's glide costs little. The owner keeps the ink as it is (20 October); it is timed on her laptop with IMP-10 before anything changes | Waits | P2 |

**Order:** [review-plan.md](review-plan.md) is done. ARCH-7 and ARCH-24's rest (smooth typing's ink)
wait for the laptop's own timings (IMP-10).

**Saving and backups, reviewed again on 14 December** (read-only, each finding then checked in the code),
after Eva deleted more than she meant (it was all in Deleted). Fixed that day: words typed while the window
closes (the Drive backup takes seconds and the page stays open) are saved before it goes; a chapter's
snapshot before its delete holds the page's last unsaved words; resetting the example books asks first. Also
fixed that day: ARCH-25 (nothing on the page takes typing while a switch runs, and a note or to-do refused
for a project that closed goes into a rescue copy for it, offered when it opens again) and ARCH-26 (a
snapshot kept before a change stays a week however many come after it, then the newest 20; at most 200),
and ARCH-27 (a clock set back by a flat battery: the backup just written is never pruned, earlier versions
are taken, kept and listed in the order they were made, and a last time in the future counts as due).
ARCH-29 (a search across projects could close the connection of a project opened meanwhile) was confirmed in
the SQL plugin's source and fixed on 24 December. Still open:

| ID | What | Status | Pri |
|----|------|--------|-----|
| **ARCH-28** Backups after a new folder | Changing the backup folder keeps each project's "unchanged since" memory, so the new folder gets nothing until a project changes; projects she doesn't open are never backed up. Fix: forget it when the folder changes; maybe a one-time backup of every library project | Open | P2 |
| **ARCH-30** Small ones | Kept copies named to the second, so two erases of same-titled writings in one second keep one (`kept.ts`); "Moj disk" and other localized Drive names aren't seen as synced (`library.ts`); the picture cache is keyed by file path, so a project trashed and remade at that path in one session may skip storing a picture; Drive keeps 20 backups per project by count, two or three days of her writing (keep one a day for a month too); snapshots (up to 118 per writing, each with every note) and pictures only grow | Open | P3 |

**Not checked:**

- The laptop's real numbers: the typing check's are with the processor slowed four times (IMP-10).
- How Drive for desktop locks files.

## The review of 24 December 2026

The whole app, its rules and its settings: read, tested on the real modules, and driven in the built app at
1366×768. Nothing in the stack needs replacing. Its text-safety findings were fixed the same day, for 0.5.8:
chapters of the same title when a document comes back from Word, scene breaks in Word files, what an earlier
version keeps, ARCH-29, Replace all and find's list after a project switch, a start whose project won't open,
words left in Quick idea, the Outline or a field, Tab on the page, and the restore guide's word counts. The
rest, by what it touches; "read" means seen in the code only, not tried.

**Saving, backups and releases**

| ID | What | Status | Pri |
|----|------|--------|-----|
| **ARCH-31** Backups leave things out | A backup holds neither her personal dictionary nor where her ideas lie on the map (`readWholeProject`), so a project brought back on a new computer has lost both | Open | P2 |
| **ARCH-32** Within the hour | Text written and wiped in one sitting, less than an hour after the last earlier version, is in none; Ctrl+Z has it only until she leaves the chapter (IMP-96). Fix: keep one too before a save that takes away much of a chapter | Open | P2 |
| **ARCH-33** Updating | The page is closed for the whole download, with no cancel and no time limit (`updates.svelte.ts`; read). Fix: download first, close the page only to install | Open | P2 |
| **ARCH-34** The release script | A file changed while `release.mjs` builds can end up in the signed installer without being in the tag (read). Fix: build from a clean copy of the commit, or stop when the files changed; run `cargo test` as well | Open | P2 |
| **ARCH-35** A % in a project's name | The file's path goes into `sqlite:…` as it is, where %-codes are decoded, so a name such as "100%25" opens another file (read). Fix: write % as %25 in the three places that make the address | Open | P3 |
| **ARCH-36** A backup as she closes | Closing while the hourly backup is already running joins that one, so the last words go into the project but not into that backup (read) | Open | P3 |
| **ARCH-37** Small ones | Notes and to-dos restored while Write is open don't show until the project opens again (load the organizer in `versions.putBack` and `restoreContent`); a large backup or picture is read on the window's own thread (`read_backup_file`, `read_image_file`); Open another project takes any .db file, also one in a synced folder; a project folder copied in Explorer keeps its id, so the two count as one for backups | Open | P3 |

**Writing**

| ID | What | Status | Pri |
|----|------|--------|-----|
| **IMP-91** Typographic quotes and dashes | Quotes stay straight, and -- and ... stay as typed; Word turns them as she types. By the text's language; no automatic capitals either. The biggest gap for a novelist | Asks the owner: „…“ or »…« | P2 |
| **IMP-92** Tab and the first line | Since 24 December Tab stays on the page and types nothing (in a list it moves the item in). What it should do: indent the paragraph's first line, as in Word, or put in a tab | Asks the owner | P2 |
| **IMP-93** The floating bar covers her line | At the foot of a 1366×768 window the line she is typing lies under it. Fix: scroll so the line stays above the bar | Open | P2 |
| **IMP-94** A date becomes a list | "12. junija" at the start of a paragraph turns into a numbered list, and every export numbers it from 1. Fix: only "1." starts a list, and a list keeps the number it starts at when exported | Open | P2 |
| **IMP-95** Replace | It loses the capital ("Hiša" becomes "koča") and can drop a comment or a note link on the word. Fix: keep both | Open | P2 |
| **IMP-96** Undo and her place | Going to another chapter or view and back forgets Undo and where she was (read) | Open | P2 |
| **IMP-97** Slips on the page | The paragraph after a scene break stays centred; typing with a footnote selected replaces it; a comment grows when its words are copied, and shrinks through Word and back | Open | P2 |
| **IMP-98** Documents in and out | A Word file whose title is a Heading 1 and whose chapters are Heading 2 comes in as one page; pictures pasted from Word keep an address on her disk and don't show; Markdown signs in her text aren't escaped on export; part names go only into Word; a duplicate is named "… copy" in Slovenian too | Open | P2 |
| **IMP-99** Find and repetitions | Find misses a word beside curly quotes, or a phrase with a non-breaking or double space; Repetitions misses many Slovenian endings | Open | P3 |
| **IMP-100** Word's other keys | Ctrl+Enter (a new page), Shift+F3 (capitals), F3, Ctrl+K, Ctrl+Space (plain text), Ctrl+Shift+Space; Ctrl+Alt+F for a footnote and the heading keys on a Slovenian keyboard; joining a chapter to the one before; who wrote a comment, and replies, for work with an editor | Open | P3 |

**The interface**

| ID | What | Status | Pri |
|----|------|--------|-----|
| **IMP-101** Faint small text | Measured: about 50 kinds of 10 to 12.5 px text across the themes are under 4.5:1, some 2.6:1; worst are Home's details, chapter counts and the ribbon's labels | Open | P2 |
| **IMP-102** What Pensieve tells her | Notices show only in Write, so an idea saved from Home says nothing, and go after 3.5 seconds; errors that aren't about saving, a failed hourly backup too, read "Not saved", cut short; leaving Write flashes "Neshranjeno" and saves with nothing changed. Fix: one place for notices in every view, "Not saved" only when it is so | Open | P2 |
| **IMP-103** Link a note won't close | Neither Escape nor a click beside it closes the toolbar's list of notes, and it covers Find | Open | P2 |
| **IMP-104** Continue writing on a missing project | It says the project isn't there, but still opens Write, on another project (read) | Open | P2 |
| **IMP-105** Small targets and the keyboard | Many buttons are 18 to 22 px (settings, language, the tree's +); a delete question starts on Delete; the arrows don't move within a set of choices; some windows lose the keyboard when what had it goes | Open | P3 |
| **IMP-106** Mixed signals | SL/EN means the interface on Home and the text's language elsewhere; "Odprta opravila" shows finished ones too; the theme is chosen in three places; a project's own goals and language sit among Pensieve's settings; one switch is drawn two ways, about ten times over; Notes has Windows' blue checkboxes; "ODPRTO" runs into a long title on Home | Open | P3 |
| **IMP-107** Room at 1366×768 | Book never shows a whole page; the first window is 800 px high, taller than her screen. The page stays bright in the dark themes, in Zen too: on purpose, but ask Eva | Open | P3 |
| **IMP-108** Slovenian number forms | `pomodoroHint`, `pomodoroBreakNow`, `wordsToday` and `writingsAdded` are wrong for some numbers | Open | P3 |
| **IMP-109** Small ones | Svelte reports `state_unsafe_mutation` in the selection bar; Move to…'s list can leave the screen; a message in Settings stays after it no longer holds; the question before joining chapters and the tip on the views describe how it used to be | Open | P3 |

**Housekeeping**

| ID | What | Status | Pri |
|----|------|--------|-----|
| **IMP-110** Dependencies | `npm audit` lists 7: vite critical, SvelteKit and mammoth high, mostly in the development server. mammoth reads her Word files, so it goes first. Node 20 here, 22 in SETUP and CI | Open | P2 |
| **IMP-111** Leftovers | The spell-check trial page and its `probe_spellcheck` still ship; 11 unused strings; [review-plan.md](review-plan.md) is finished; the branches `docs/design-gaps` and `feat/0.3` are old; Hushed Tales is still 0.5.6 | Open | P3 |
| **IMP-112** Rules for the AI agents | `.cursor/rules` isn't read by Claude Code, and some of it is out of date (the themes, Slovenian spell check, "not distributed", Context7); the design skill sits where Claude Code doesn't look. The changes were proposed on 24 December | Asks the owner | P3 |

**For the owner to decide:** the quotes she uses (IMP-91), what Tab does (IMP-92), whether Pensieve goes on
saying *vaš* to her (it suits Hushed Tales; it reads stiffly in an app made for her), and the rules (IMP-112).

## Known differences from the design system

On purpose: keep them when matching the design.

- **The page:** plain, with no running head, chapter label, drop cap or first-line indents; 12 pt, lines 1.5
  apart, paragraphs a little apart. Pages are wider (Book 760–960 px) and grow with the room.
- **Paper:** no second sheet drawn under the page; Pages (A4 or A5) instead.
- **Goals:** no streak and no goal meter in the floating bar; a Goals list beside the page.
- **The floating bar:** the looks as icons, the sound and the keys' sound with their volumes, and the
  pomodoro; no book total, language or save state.
- **Themes and sound:** Sunset and Forest themes and "Day and night"; sound is its own choice in any theme (no Night
  rain).
- **Write:** the panel shows one list at a time; no chapter statuses; both side lists have a hide
  button; scrollbars are slim; the library's + has a menu in words; sparks drift over the desk in Candlelit.
- **The language badge:** the selected text's language, or the open chapter's, as EN or SL, not the project's
  (WIN-3; owner, 20 October).
- **The brand:** the owner's Basin mark (`design-system/exports/pensieve-icons`), not a "P" square; it moves
  on Home only, so nothing moves beside the page she types on.
- **Home:** hers on the left (the large mark beside the greeting, the Continue card, a short to-do list),
  every project on the right as cards or a table, the two as wide as each other; no chapter strip, chapter
  statuses (the owner's drawing of 13 October shows "Osnutek"; statuses were dropped on 12 October), recent
  notes or progress bars. Another project from elsewhere opens from the library's +, not from Home.

## Parked ideas

From the design's early rounds, until the owner asks for one: headings
listed under each chapter, a synopsis and goal bar on the open chapter, a styles gallery, Paste, Cut and
Copy buttons, a ruler, to-do counts on the To-dos button and the Home cards.

## Check by hand on the laptop

The browser checks can't reach these: the desktop window, Windows, Word, Google Drive and the laptop
itself. Most worth doing once on Eva's laptop, with the installed release:

1. **Updates:** publish a newer release ([releasing.md](releasing.md)), then Settings → General → Check for
   updates. The window bar offers it; one click saves, installs it and opens Pensieve again, with
   everything as it was.
2. **First start** on a computer where Pensieve never ran: Slovenian, Documents\Pensieve\My first project,
   the welcome page.
3. **Speed:** IMP-10 above.
4. **The window bar:** WIN-1 above.
5. **Close and start again** with the long test book open: Home appears, and Continue writing opens the
   chapter straight away.
6. **Earlier versions:** restore the open chapter (the page shows the older text and keeps it after typing),
   then delete a note and restore the whole book (it asks first, and the note comes back).
7. **Backups:** pick a folder inside Google Drive, Back up now, then Settings → Backup & export → Restore
   from a backup.
8. **Word:** Export Word for a book with parts and open it in Word (the navigation pane shows parts,
   chapters and subheadings at 12 pt); bring it back with the writing's Bring back from Word.
9. **Word copy:** choose a folder, type, switch windows (the copy updates); change it in Word and save
   (Pensieve stops updating it and says why).
10. **Print / PDF** prints every chapter.
11. **Spell check** underlines in both languages; a word removed from the dictionary in Settings → Language
    is underlined again. Windows 10 checks Slovenian only with its Slovenian language added (Settings → Time
    & Language → Language); without it, Slovenian words aren't underlined.
12. **Sound:** ambience starts with the first click and keeps playing in Gentle mode; keystroke sounds
    follow the keys.
13. **The library:** rename and drag the open project's folder; her files open with a double click; a Word
    file comes in as a new writing.
14. **Dropped from Explorer:** drag her manuscript's Word file onto Home (New project from it) and into Write
    (a new writing); a picture dropped there is refused with a word, and nothing ever opens in Pensieve's place.
15. **OpenDocument:** a manuscript saved by LibreOffice (.odt), with a footnote, a comment and a picture,
    brought in as a new writing: the checks use files made the way LibreOffice writes them, not one from it.
16. **New project** from one of her real Word files, and from a folder of her Word and text files as one
    book: the chapters come in order, with their headings, italics and pictures, the breaks between scenes,
    and č, š, ž.
    Then paste a chapter of her manuscript from Word: its headings, italics, lists and footnotes come in, and
    nothing of Word's (the check uses Word's clipboard format, not her own Word).
17. **Pages** (A4) on the long test book: no flicker while opening chapters and typing.
