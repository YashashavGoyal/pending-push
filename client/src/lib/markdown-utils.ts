/**
 * Pure markdown block tokenizer & URL safety validator shared across readers and Studio preview.
 */

export type MarkdownBlock =
  | { type: 'code'; lang: string; content: string }
  | { type: 'heading'; level: number; text: string; slug: string }
  | { type: 'blockquote'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'hr' }
  | { type: 'paragraph'; text: string };

export function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function parseMarkdownBlocks(rawContent: string): MarkdownBlock[] {
  const normalized = (rawContent || '').replace(/\r\n/g, '\n');
  if (!normalized.trim()) return [];

  const blocks: MarkdownBlock[] = [];
  const rawChunks = normalized.split(/(```[\s\S]*?```)/g);

  for (const chunk of rawChunks) {
    if (chunk.startsWith('```') && chunk.endsWith('```') && chunk.length >= 6) {
      const inner = chunk.slice(3, -3);
      const newlineIdx = inner.indexOf('\n');
      let lang = 'plaintext';
      let content = inner;

      if (newlineIdx === -1) {
        // Single-line fence like ```ts const x = 1``` or ```code```
        const firstSpace = inner.indexOf(' ');
        if (firstSpace > 0 && /^[a-zA-Z0-9_-]+$/.test(inner.slice(0, firstSpace))) {
          lang = inner.slice(0, firstSpace);
          content = inner.slice(firstSpace + 1);
        }
      } else {
        lang = inner.slice(0, newlineIdx).trim() || 'plaintext';
        content = inner.slice(newlineIdx + 1);
      }

      blocks.push({ type: 'code', lang, content: content.replace(/\n$/, '') });
      continue;
    }

    const paragraphs = chunk.split(/\n\n+/);
    for (const pText of paragraphs) {
      const trimmed = pText.trim();
      if (!trimmed) continue;

      // Split single-newline blocks starting with heading(s) cleanly so trailing lines are preserved
      const lines = trimmed.split('\n');
      let idx = 0;

      while (idx < lines.length) {
        const line = lines[idx].trim();
        if (!line) {
          idx++;
          continue;
        }

        const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
        if (headingMatch) {
          const text = headingMatch[2].trim();
          blocks.push({
            type: 'heading',
            level: headingMatch[1].length,
            text,
            slug: slugifyHeading(text),
          });
          idx++;
          continue;
        }

        if (line === '---' || line === '***') {
          blocks.push({ type: 'hr' });
          idx++;
          continue;
        }

        if (line.startsWith('>')) {
          const quoteLines: string[] = [];
          while (idx < lines.length && lines[idx].trim().startsWith('>')) {
            quoteLines.push(lines[idx].trim().replace(/^>\s?/, ''));
            idx++;
          }
          blocks.push({ type: 'blockquote', text: quoteLines.join('\n') });
          continue;
        }

        if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
          const ordered = /^\d+\.\s+/.test(line);
          const listItems: string[] = [];
          const pattern = ordered ? /^\d+\.\s+(.*)$/ : /^[-*]\s+(.*)$/;
          while (idx < lines.length && pattern.test(lines[idx].trim())) {
            const m = lines[idx].trim().match(pattern);
            if (m) listItems.push(m[1]);
            idx++;
          }
          blocks.push({ type: 'list', ordered, items: listItems });
          continue;
        }

        const paraLines: string[] = [];
        while (idx < lines.length) {
          const current = lines[idx].trim();
          if (
            !current ||
            /^(#{1,4})\s+/.test(current) ||
            current === '---' ||
            current === '***' ||
            current.startsWith('>') ||
            /^[-*]\s+/.test(current) ||
            /^\d+\.\s+/.test(current)
          ) {
            break;
          }
          paraLines.push(lines[idx]);
          idx++;
        }
        if (paraLines.length > 0) {
          blocks.push({ type: 'paragraph', text: paraLines.join('\n').trim() });
        }
      }
    }
  }

  return blocks;
}
