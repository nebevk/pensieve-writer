import { Extension } from "@tiptap/core";
import { isLeadLine } from "$lib/chapters/page";
import { backspaceIndent, tabBack, tabForward } from "./indents";

/**
 * Word's alignment keys (owner, 14 October): Ctrl+L, E, R and J align left, centre, right and justify, as
 * the toolbar does, before the editor's own Ctrl+E (code) can take the key. On a page (`page`), its title
 * and part lines keep their style, as the toolbar leaves them; the key does nothing there.
 *
 * Tab on a page does what Word's does (owner, 24 December; indents.ts), and never leaves the page: it used to go to
 * the next button, and the words typed after it nowhere. Shift+Tab, with no indent to take back, is the way out of
 * the page by keyboard.
 */
export const WordKeys = Extension.create<{ page: boolean }>({
  name: "wordKeys",
  priority: 1000,

  addOptions() {
    return { page: false };
  },

  addKeyboardShortcuts() {
    const align = (side: "left" | "center" | "right" | "justify") => () => {
      const { doc, selection } = this.editor.state;
      if (!(this.options.page && isLeadLine(doc, selection.$from.index(0)))) this.editor.chain().focus().setTextAlign(side).run();
      // Taken either way: never code, and never Ctrl+R's reload.
      return true;
    };
    const tab = () => {
      if (!this.options.page) return false;
      const { state, view, commands } = this.editor;
      tabForward(state, view.dispatch.bind(view), () => commands.sinkListItem("listItem"));
      return true;
    };
    const onPage = (command: typeof tabBack) => () => this.options.page && command(this.editor.state, this.editor.view.dispatch.bind(this.editor.view));
    return {
      "Mod-l": align("left"),
      "Mod-e": align("center"),
      "Mod-r": align("right"),
      "Mod-j": align("justify"),
      Tab: tab,
      "Shift-Tab": onPage(tabBack),
      Backspace: onPage(backspaceIndent),
    };
  },
});
