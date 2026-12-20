// PDF ingestion for the Reading Library and Book importers — extracts real text
// so PDFs read like every other book (chapters, progress, font controls), with
// the native browser viewer as fallback for scanned or encrypted files.
//
// Chapter resolution, in order:
//   1. the document outline / bookmarks (best signal)
//   2. font-size heading detection ("Chapter" titles embedded as large text)
//   3. page-range chunks (always works for text-layer PDFs)
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfChapterDraft {
  title: string;
  content: string;
}

export interface ParsedPdfBook {
  title: string;
  author: string;
  chapters: PdfChapterDraft[];
  pageCount: number;
}

const PAGES_PER_FALLBACK_CHAPTER = 12;
const MAX_HEADING_CHAPTERS = 120;

type TextItemLike = {
  str?: string;
  transform?: number[];
  height?: number;
  width?: number;
};

type Line = { y: number; x: number; text: string; size: number };

/** Group positioned text items into logical lines (one page). */
function extractLines(items: TextItemLike[]): Line[] {
  const lines: Line[] = [];
  for (const item of items) {
    const str = String(item?.str || '');
    if (!str.trim()) continue;
    const x = item?.transform?.[4] ?? 0;
    const y = item?.transform?.[5] ?? 0;
    const size = Math.abs(item?.height || item?.transform?.[3] || 0);
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - y) < 3) {
      last.text += (last.text && !last.text.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
      last.size = Math.max(last.size, size);
    } else {
      lines.push({ y, x, text: str, size });
    }
  }
  // Lines arrive in drawing order; restore reading order.
  lines.sort((a, b) => b.y - a.y || a.x - b.x);
  return lines;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Join lines into paragraphs, breaking where the vertical gap exceeds leading. */
function linesToParagraphs(lines: Line[]): string {
  if (!lines.length) return '';
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) gaps.push(Math.abs(lines[i - 1].y - lines[i].y));
  const medianGap = median(gaps);
  const paragraphGap = Math.max(10, medianGap * 1.6);

  const paragraphs: string[][] = [];
  let current: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const gapBreak = i > 0 && Math.abs(lines[i - 1].y - lines[i].y) > paragraphGap;
    const pageBreak = i > 0 && Math.abs(lines[i - 1].y - lines[i].y) > 150;
    if ((gapBreak || pageBreak) && current.length) {
      paragraphs.push(current);
      current = [];
    }
    const text = lines[i].text.trim();
    if (text) current.push(text);
  }
  if (current.length) paragraphs.push(current);
  return paragraphs.map((group) => group.join(' ')).join('\n\n');
}

async function resolveDestToPage(doc: pdfjsLib.PDFDocumentProxy, dest: unknown): Promise<number | null> {
  try {
    let destination = dest;
    if (typeof destination === 'string') destination = await doc.getDestination(destination);
    if (Array.isArray(destination) && destination[0]) {
      const index = await doc.getPageIndex(destination[0] as any);
      return index + 1; // 1-based page number
    }
  } catch {
    // Unresolvable destination — treat as unknown.
  }
  return null;
}

type OutlineHit = { title: string; page: number };

async function outlineChapters(doc: pdfjsLib.PDFDocumentProxy): Promise<Array<{ title: string; startPage: number; endPage: number }>> {
  let outline: any[] | null = null;
  try {
    outline = (await doc.getOutline()) as any[];
  } catch {
    outline = null;
  }
  if (!outline?.length) return [];

  // Walk depth-0/1 entries only: deep bookmarks make poor chapter boundaries.
  const hits: OutlineHit[] = [];
  const walk = async (entries: any[], depth: number) => {
    for (const entry of entries) {
      if (depth <= 1) {
        const page = await resolveDestToPage(doc, entry?.dest);
        if (page != null && entry?.title) hits.push({ title: String(entry.title).trim(), page });
      }
      if (entry?.items?.length && depth < 1) await walk(entry.items, depth + 1);
    }
  };
  await walk(outline, 0);
  hits.sort((a, b) => a.page - b.page);

  // One boundary per page, drop noise entries.
  const deduped: OutlineHit[] = [];
  for (const hit of hits) {
    if (!hit.title || hit.page < 1) continue;
    const last = deduped[deduped.length - 1];
    if (last && last.page === hit.page) continue;
    deduped.push(hit);
  }
  if (deduped.length < 2) return [];

  const chapters: Array<{ title: string; startPage: number; endPage: number }> = [];
  for (let i = 0; i < deduped.length; i++) {
    chapters.push({
      title: deduped[i].title,
      startPage: deduped[i].page,
      endPage: i + 1 < deduped.length ? deduped[i + 1].page - 1 : doc.numPages,
    });
  }
  return chapters.filter((c) => c.endPage >= c.startPage);
}

/**
 * Find chapter headings via typography: lines clearly larger than body text.
 * Guards against running headers (repeated text), page numbers and sentences.
 */
function detectHeadingChapters(allLines: Array<Line & { page: number }>): Array<{ title: string; lines: Line[] }> | null {
  const sized = allLines.filter((line) => line.size > 0);
  if (sized.length < 20) return null;
  const bodySize = median(sized.map((line) => line.size));
  const threshold = bodySize * 1.28;

  const counts = new Map<string, number>();
  for (const line of allLines) counts.set(line.text, (counts.get(line.text) || 0) + 1);

  const candidates: Array<Line & { page: number }> = [];
  for (const line of allLines) {
    const text = line.text.trim();
    if (text.length < 3 || text.length > 90) continue;
    if (line.size < threshold) continue;
    if ((counts.get(line.text) || 0) > 2) continue;
    if (/[.,;!?]$/.test(text)) continue;
    if (/^\d+$/.test(text)) continue;
    candidates.push(line);
  }
  if (candidates.length < 2 || candidates.length > MAX_HEADING_CHAPTERS) return null;

  // Split the line stream at each heading candidate.
  const segments: Array<{ title: string; lines: Line[] }> = [];
  let current: { title: string; lines: Line[] } | null = null;
  let candidateIndex = 0;
  for (const line of allLines) {
    const isHeading = candidateIndex < candidates.length && line === candidates[candidateIndex];
    if (isHeading) {
      if (current) segments.push(current);
      current = { title: line.text.trim().replace(/\s+/g, ' '), lines: [] };
      candidateIndex++;
      continue;
    }
    if (!current) {
      // Preamble before the first heading — fold into the first chapter below.
      continue;
    }
    current.lines.push(line);
  }
  if (current) segments.push(current);
  if (!segments.length) return null;

  // Fold pre-heading preamble into the first chapter so no text is lost.
  const firstHeading = candidates[0];
  const leading: Line[] = [];
  for (const line of allLines) {
    if (line === firstHeading) break;
    leading.push(line);
  }
  if (leading.length) segments[0].lines = [...leading, ...segments[0].lines];

  return segments;
}

function fallbackChapters(pageCount: number): Array<{ title: string; startPage: number; endPage: number }> {
  const chapters: Array<{ title: string; startPage: number; endPage: number }> = [];
  for (let start = 1; start <= pageCount; start += PAGES_PER_FALLBACK_CHAPTER) {
    const end = Math.min(pageCount, start + PAGES_PER_FALLBACK_CHAPTER - 1);
    chapters.push({
      title: start === end ? `Page ${start}` : `Pages ${start}–${end}`,
      startPage: start,
      endPage: end,
    });
  }
  return chapters;
}

function cleanTitle(value: unknown): string {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

/** Read just the document metadata (for shelf labels at upload time). */
export async function readPdfMetadata(file: File): Promise<{ title: string; author: string } | null> {
  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    loadingTask = pdfjsLib.getDocument({ data });
    const doc = await loadingTask.promise;
    const meta = await doc.getMetadata();
    const info = (meta?.info || {}) as Record<string, unknown>;
    return {
      title: cleanTitle(info.Title) || cleanTitle((meta as any)?.metadata?.get?.('dc:title')),
      author: cleanTitle(info.Author) || cleanTitle((meta as any)?.metadata?.get?.('dc:creator')),
    };
  } catch {
    return null;
  } finally {
    await loadingTask?.destroy().catch(() => {});
  }
}

/**
 * Parse a PDF into readable chapters. Throws when the file cannot be parsed at
 * all (callers fall back to the native viewer).
 */
export async function parsePdfFile(file: File): Promise<ParsedPdfBook> {
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const doc = await loadingTask.promise;
  try {
    const meta = await doc.getMetadata().catch(() => null);
    const info = (meta?.info || {}) as Record<string, unknown>;
    const title = cleanTitle(info.Title) || file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
    const author = cleanTitle(info.Author);

    // Extract every page's lines once — chapter strategies slice from this cache.
    const pages: Line[][] = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(extractLines(content.items as TextItemLike[]));
      page.cleanup();
    }
    const allLines = pages.flatMap((lines, index) => lines.map((line) => ({ ...line, page: index + 1 })));

    let chapters: PdfChapterDraft[] = [];

    // 1) Document outline / bookmarks.
    const spans = await outlineChapters(doc);
    if (spans.length) {
      for (const span of spans) {
        const slice = pages.slice(span.startPage - 1, span.endPage).flat();
        const content = linesToParagraphs(slice).trim();
        if (!content && spans.length > 1) continue;
        chapters.push({ title: span.title, content });
      }
    }

    // 2) Font-size heading detection.
    if (!chapters.length) {
      const detected = detectHeadingChapters(allLines);
      if (detected) {
        chapters = detected
          .map((segment) => ({ title: segment.title, content: linesToParagraphs(segment.lines).trim() }))
          .filter((chapter) => chapter.content || chapter.title);
      }
    }

    // 3) Page-range chunks — always works for a text layer.
    if (!chapters.length) {
      for (const span of fallbackChapters(doc.numPages)) {
        const slice = pages.slice(span.startPage - 1, span.endPage).flat();
        chapters.push({ title: span.title, content: linesToParagraphs(slice).trim() });
      }
    }

    if (!chapters.length) {
      chapters.push({ title: title || 'Full document', content: linesToParagraphs(pages.flat()).trim() });
    }

    return { title, author, chapters, pageCount: doc.numPages };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}
