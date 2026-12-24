---
description: English and Slovenian text, spell check, and per-language behavior in the editor
paths:
  - "src/**/editor/**"
  - "src/**/*spell*"
  - "src/**/*i18n*"
---
- Content language is stored per project/chapter and can be set per selection (en, sl).
- Spell check is Windows' own, through WebView2, following the text's `lang`. English and Slovenian both work (tested 1 October).
- The personal dictionary is kept in each project (ED-13).
- Typography: quotes, dashes and the ellipsis turn as she types, „…“ in Slovenian text and “…” in English (ED-17, `src/lib/editor/smartTyping.ts`). Only characters typed by hand turn, never pasted text; Slovenian letters are never touched.
- Slovenian interface texts address her formally (*vaš*, not *tvoj*; owner, 24 December).
