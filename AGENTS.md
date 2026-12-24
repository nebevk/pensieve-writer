# Pensieve: project instructions for AI agents

Pensieve is a cozy, minimalist desktop writing app (a lightweight Word alternative with chapters, notes/todos, book view, and zen mode) written for one person, Eva. The repository is public, and a second edition, Hushed Tales, is published for friends.
Full requirements: `docs/requirements.md` (read it before big features; requirement IDs like ED-1, CH-4, SV-1 refer to it).
Open work, and where the app differs from `design-system/` on purpose: `docs/backlog.md`.

## Stack
- Tauri v2 (Rust backend, thin) + Svelte + TypeScript (app logic) + TipTap editor
- SQLite (Tauri SQL plugin) for project data; one file per project
- Target: Windows 10 or newer on an OLDER laptop. Performance and smoothness matter more than features.

## Principles (do not violate)
1. **Never lose the user's text.** Autosave, atomic writes, local snapshots. See `.claude/rules/data-safety.md`.
2. **Typing latency is sacred.** Decoration (animation, ambience) must never slow the editor. See `.claude/rules/cozy-ui-performance.md`.
3. **Word-familiar UX.** Standard shortcuts (Ctrl+B/I/U/Z/Y/S/F), familiar toolbar icons and menu names.
4. **Simple over clever.** Prefer small, readable code. Do not add features outside `docs/requirements.md` without asking.
5. **Two languages:** English and Slovenian (spell check, UI strings; see `.claude/rules/language-spellcheck.md`). Use UTF-8 everywhere; test with č, š, ž.
6. **Local-first, no telemetry, no account.** Cloud backup = snapshot files written to a Google Drive-synced folder (never keep the live database inside a synced folder).

## Commands
- `npm install` : install dependencies
- `npm run tauri dev` : run the desktop app in development. The owner's holds port 1420: never start a second dev server; test a build on another port
- `npm run check` : type-check (svelte-check / tsc)
- `npm test` : unit tests (Vitest); on Windows run it from `C:\…` with a capital C, or every file fails
- `npm run test:browser` : the browser checks, the built app driven in headless Edge (see `tests/browser/README.md`); `-- find home` runs only those
- `npm run build` / `npm run tauri build` : production build / installer
- `npm run release -- 0.2.0 --notes "…" --publish` : a signed release, committed, tagged, pushed and published on GitHub Releases, which installed copies update from (see `docs/releasing.md`; needs the key in `%USERPROFILE%\.tauri` and the GitHub CLI signed in; without `--publish` it only builds)

## Working style
- Work in small steps; after each step the app must still run (`npm run tauri dev`).
- Look up current Tauri v2, Svelte and TipTap docs instead of guessing APIs (Context7 where it is set up, otherwise the official docs).
- Ask before adding a dependency; prefer well-maintained, small ones.
- Commit-sized changes with clear messages (conventional commits: `feat:`, `fix:`, `docs:`, `chore:`).
- Definition of done: runs, type-checks, no console errors, matches the requirement ID, text still saves after a forced app close.
- Keep the docs current: when a feature lands or the owner decides something, update the requirement's text and status in `docs/requirements.md` (a decision also goes in its Decisions list), and take finished items out of `docs/backlog.md`.
