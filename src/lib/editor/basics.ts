import { InputRule, Node, wrappingInputRule } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

const BY_SIGN = ["bulletList", "heading", "blockquote"];

/** The same rule, but only for a space typed after its sign: TipTap tries its rules on Enter as well. */
const withSpace = (rule: InputRule) =>
  new InputRule({
    ...rule,
    find: (text) => {
      const found = text.endsWith(" ") ? (rule.find as RegExp).exec(text) : null;
      return found && { index: found.index, text: found[0] };
    },
  });

/**
 * The editor's basics, with lists, headings and quotations that begin as she types only as in Word (IMP-94). TipTap's
 * own begin with Enter too, so a scene's "1.", "*" or "#" alone on its line became a list or a new part, and the Enter
 * was lost. Its numbered list begins at any number, so a date ("12. junija") lost its own to one; and it makes lists of
 * pasted plain text, which stays as it is (ED-17).
 */
export const Basics = StarterKit.extend({
  addExtensions() {
    return (this.parent?.() ?? []).map((extension) => {
      if (extension.name === "orderedList") {
        return (extension as Node).extend({
          // Never joined to a list right above, which goes on with Enter.
          addInputRules() {
            return [wrappingInputRule({ find: /^1\. $/, type: this.type, joinPredicate: () => false })];
          },
          // Its one plugin makes a list of pasted plain text.
          addProseMirrorPlugins: () => [],
        });
      }
      if (!BY_SIGN.includes(extension.name)) return extension;
      return (extension as Node).extend({
        addInputRules() {
          return (this.parent?.() ?? []).map(withSpace);
        },
      });
    });
  },
}).configure({ link: false });
