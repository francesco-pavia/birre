export type CronacheBlock =
  | { kind: "heading"; text: string }
  | { kind: "rule" }
  | { kind: "paragraph"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "list"; items: string[] };

/**
 * The AI prompt sometimes emits Markdown even though the journal is stored as
 * plain text. Parse only the small subset it actually uses so the UI can style
 * it without ever injecting raw HTML.
 */
export function parseCronacheContent(content: string): CronacheBlock[] {
  const blocks: CronacheBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  let quote: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    const text = paragraph.join(" ");
    blocks.push(
      text.startsWith("“")
        ? { kind: "quote", text }
        : { kind: "paragraph", text },
    );
    paragraph = [];
  };
  const flushList = () => {
    if (list.length === 0) return;
    blocks.push({ kind: "list", items: list });
    list = [];
  };
  const flushQuote = () => {
    if (quote.length === 0) return;
    blocks.push({ kind: "quote", text: quote.join(" ") });
    quote = [];
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/\s{2,}$/, "");

    if (!line) {
      flushAll();
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushAll();
      blocks.push({ kind: "rule" });
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushAll();
      blocks.push({
        kind: "heading",
        text: heading[2].replace(/\s+#+$/, "").trim(),
      });
      continue;
    }

    const quoted = line.match(/^>\s?(.*)$/);
    if (quoted) {
      flushParagraph();
      flushList();
      quote.push(quoted[1].trim());
      continue;
    }

    const bullet = line.match(/^[-*]\s+(.+)$/);
    if (bullet) {
      flushParagraph();
      flushQuote();
      list.push(bullet[1].trim());
      continue;
    }

    flushList();
    flushQuote();
    paragraph.push(line);
  }

  flushAll();
  return blocks;
}

/** Plain text for labels and kicker detection, with Markdown markers removed. */
export function cronachePlainText(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/_(.+?)_/g, "$1")
    .replace(/^#+\s*/, "")
    .trim();
}
