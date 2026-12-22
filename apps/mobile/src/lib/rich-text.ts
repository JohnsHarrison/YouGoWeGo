// A small, safe text format for collab terms, typed with simple marks (the editor's toolbar
// adds them for you):
//
//   # Big heading            ## Small heading
//   - bullet item
//   **bold**   *italic*   ++underline++   ==highlight==   [link text](https://…)
//
// It's stored as plain text, so it needs no special database support, and anything that
// isn't one of these marks just shows as written.

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'bold' | 'italic' | 'underline' | 'highlight'; children: Inline[] }
  | { kind: 'link'; url: string; children: Inline[] };

export type Block =
  | { kind: 'heading'; level: 1 | 2; content: Inline[] }
  | { kind: 'bullet'; content: Inline[] }
  | { kind: 'paragraph'; content: Inline[] }
  | { kind: 'space' };

const STYLES: {
  kind: 'bold' | 'underline' | 'highlight' | 'italic';
  re: RegExp;
}[] = [
  { kind: 'bold', re: /\*\*(.+?)\*\*/ },
  { kind: 'underline', re: /\+\+(.+?)\+\+/ },
  { kind: 'highlight', re: /==(.+?)==/ },
  { kind: 'italic', re: /\*(.+?)\*/ },
];
const LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/i;

/** Splits one line into plain and styled pieces. Styles can be nested inside each other. */
export function parseInline(text: string): Inline[] {
  if (!text) return [];
  // Whichever mark starts first wins; on a tie, the order above (bold before italic).
  let best: { index: number; length: number; node: Inline } | null = null;

  const link = LINK.exec(text);
  if (link) {
    best = {
      index: link.index,
      length: link[0].length,
      node: { kind: 'link', url: link[2], children: parseInline(link[1]) },
    };
  }
  for (const { kind, re } of STYLES) {
    const m = re.exec(text);
    if (m && (!best || m.index < best.index)) {
      best = {
        index: m.index,
        length: m[0].length,
        node: { kind, children: parseInline(m[1]) },
      };
    }
  }

  if (!best) return [{ kind: 'text', text }];
  const before: Inline[] =
    best.index > 0 ? [{ kind: 'text', text: text.slice(0, best.index) }] : [];
  return [...before, best.node, ...parseInline(text.slice(best.index + best.length))];
}

export function parseRichText(text: string): Block[] {
  return text.split(/\r?\n/).map((line): Block => {
    let m: RegExpMatchArray | null;
    if (!line.trim()) return { kind: 'space' };
    if ((m = line.match(/^##\s+(.*)$/)))
      return { kind: 'heading', level: 2, content: parseInline(m[1]) };
    if ((m = line.match(/^#\s+(.*)$/)))
      return { kind: 'heading', level: 1, content: parseInline(m[1]) };
    if ((m = line.match(/^\s*[-•]\s+(.*)$/))) return { kind: 'bullet', content: parseInline(m[1]) };
    return { kind: 'paragraph', content: parseInline(line) };
  });
}

// ---- Editing helpers, used by the toolbar ----

export type Selection = { start: number; end: number };
export type Edit = { text: string; selection: Selection };

/**
 * Puts marks around the selected text (or removes them if they're already there). With
 * nothing selected, adds the marks with `placeholder` between them, selected so typing
 * replaces it.
 */
export function wrapSelection(
  text: string,
  sel: Selection,
  open: string,
  close = open,
  placeholder = 'text',
): Edit {
  const { start, end } = sel;
  const selected = text.slice(start, end);
  // Already wrapped: unwrap.
  if (
    start >= open.length &&
    text.slice(start - open.length, start) === open &&
    text.slice(end, end + close.length) === close
  ) {
    return {
      text: text.slice(0, start - open.length) + selected + text.slice(end + close.length),
      selection: { start: start - open.length, end: end - open.length },
    };
  }
  const inner = selected || placeholder;
  return {
    text: text.slice(0, start) + open + inner + close + text.slice(end),
    selection: {
      start: start + open.length,
      end: start + open.length + inner.length,
    },
  };
}

/** Adds a link around the selection: [selected text](url). */
export function insertLink(text: string, sel: Selection, url: string): Edit {
  const label = text.slice(sel.start, sel.end) || 'link text';
  const piece = `[${label}](${url})`;
  return {
    text: text.slice(0, sel.start) + piece + text.slice(sel.end),
    selection: { start: sel.start + 1, end: sel.start + 1 + label.length },
  };
}

type LineKind = 'h1' | 'h2' | 'bullet';
const LINE_MARK: Record<LineKind, RegExp> = {
  h1: /^#\s+/,
  h2: /^##\s+/,
  bullet: /^\s*[-•]\s+/,
};
const ANY_LINE_MARK = /^(#{1,2}\s+|\s*[-•]\s+)/;

/**
 * Turns every line the selection touches into a heading / bullet point, or back to plain
 * text if they all already are one.
 */
export function toggleLines(text: string, sel: Selection, kind: LineKind): Edit {
  const lineStart = text.lastIndexOf('\n', sel.start - 1) + 1;
  const nextBreak = text.indexOf('\n', sel.end);
  const lineEnd = nextBreak === -1 ? text.length : nextBreak;
  const lines = text.slice(lineStart, lineEnd).split('\n');

  const allMarked = lines.every((l) => LINE_MARK[kind].test(l));
  const mark = kind === 'h1' ? '# ' : kind === 'h2' ? '## ' : '- ';
  const changed = lines.map((l) => {
    const bare = l.replace(ANY_LINE_MARK, '');
    return allMarked ? bare : mark + bare;
  });

  const block = changed.join('\n');
  const newText = text.slice(0, lineStart) + block + text.slice(lineEnd);
  return {
    text: newText,
    selection: {
      start: lineStart + block.length,
      end: lineStart + block.length,
    },
  };
}
