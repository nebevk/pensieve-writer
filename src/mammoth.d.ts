declare module "mammoth" {
  /** One element of mammoth's document model: a paragraph, run, text, link, picture, table and so on. */
  export type MammothElement = {
    type: string;
    children?: MammothElement[];
    value?: string;
    styleId?: string | null;
    styleName?: string | null;
    /** `number` is what the file shows in front of it, put there by wordNumbers.ts and the OpenDocument reader. */
    numbering?: { level: string | number; isOrdered: boolean; number?: number } | null;
    alignment?: string | null;
    indent?: { start: string | null; end: string | null; firstLine: string | null; hanging: string | null };
    isBold?: boolean;
    isItalic?: boolean;
    isUnderline?: boolean;
    isStrikethrough?: boolean;
    verticalAlignment?: string;
    highlight?: string | null;
    /** A run's own font and size (in points), when it has them. */
    font?: string | null;
    fontSize?: number | null;
    href?: string;
    anchor?: string;
    breakType?: string;
    noteType?: string;
    noteId?: string;
    commentId?: string;
    contentType?: string;
    altText?: string;
    readAsBase64String?: () => Promise<string>;
  };

  export type MammothDocument = MammothElement & {
    notes: { resolve(reference: MammothElement): { body: MammothElement[] } | null };
    /** Word's comments; mammoth keeps where each one is referenced, but not the words it covers. */
    comments?: { commentId: string; body: MammothElement[]; authorName?: string | null }[];
  };

  export function convertToHtml(
    input: { arrayBuffer: ArrayBuffer } | { buffer: Uint8Array },
    options?: {
      /** Called with the document read from the file before it becomes HTML. */
      transformDocument?: (document: MammothDocument) => MammothDocument;
      styleMap?: string[];
    },
  ): Promise<{ value: string; messages: { message: string }[] }>;
}
