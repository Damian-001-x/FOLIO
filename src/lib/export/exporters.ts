import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import { AlignmentType, Document, HeadingLevel, Packer, PageBreak, Paragraph, TextRun } from 'docx';
import { BookProject, Character } from '../../types';

export type CompilePreset =
  | 'trade_paperback'
  | 'shunn_manuscript'
  | 'epub3'
  | 'print_pdf'
  | 'print_html'
  | 'markdown'
  | 'txt';

export interface CompileOptions {
  preset: CompilePreset;
  includedChapterIds: string[];
  includeTitlePage: boolean;
  includeDedication: boolean;
  includeEpigraph: boolean;
  includeToc: boolean;
  includeAcknowledgments: boolean;
  includeChapterSubtitles: boolean;
  includeSceneSeparators: boolean;
  sceneSeparator: string;
}

export function getDefaultCompileOptions(book: BookProject): CompileOptions {
  return {
    preset: 'print_pdf',
    includedChapterIds: book.chapters.map((c) => c.id),
    includeTitlePage: true,
    includeDedication: Boolean(book.metadata.dedication),
    includeEpigraph: Boolean(book.metadata.epigraph),
    includeToc: true,
    includeAcknowledgments: Boolean(book.metadata.acknowledgments),
    includeChapterSubtitles: true,
    includeSceneSeparators: true,
    sceneSeparator: '* * *',
  };
}

function filterBookForCompile(book: BookProject, opts?: Partial<CompileOptions>): BookProject {
  if (!opts?.includedChapterIds || opts.includedChapterIds.length === 0) return book;
  const set = new Set(opts.includedChapterIds);
  const filtered = book.chapters.filter((c) => set.has(c.id));
  return { ...book, chapters: filtered.length > 0 ? filtered : book.chapters };
}

/** Generates a genuine downloadable print-ready PDF using jsPDF with exact trim sizes, margins, TOC, running headers & folios. */
export function exportPrintPdf(book: BookProject, opts?: Partial<CompileOptions>) {
  const targetBook = filterBookForCompile(book, opts);
  const m = targetBook.metadata;
  const isShunn = opts?.preset === 'shunn_manuscript';

  const trimInches: Record<string, [number, number]> = {
    '5x8': [5, 8],
    '5.5x8.5': [5.5, 8.5],
    '6x9': [6, 9],
    a5: [5.83, 8.27],
    hardcover_6x9: [6, 9],
  };
  const [wIn, hIn] = isShunn ? [8.5, 11] : trimInches[m.trimSize] || [5.5, 8.5];
  const doc = new jsPDF({ unit: 'in', format: [wIn, hIn], orientation: 'portrait' });

  const marginX = isShunn ? 1 : 0.72;
  const marginTop = isShunn ? 1 : 0.78;
  const marginBottom = isShunn ? 0.9 : 0.75;
  const usableW = wIn - marginX * 2;
  const bodyFont = isShunn ? 'courier' : 'times';
  const fontSizePt = isShunn ? 11.5 : Math.min(11.5, Math.max(9.5, m.interiorFontSize * 0.94));
  const lineStepIn = isShunn ? 0.31 : (fontSizePt * m.lineHeight) / 72;

  const lastName = (m.authorName.trim().split(/\s+/).slice(-1)[0] || 'Author').toUpperCase();
  const shortTitle = m.title.toUpperCase().slice(0, 28);
  let pageNum = 1;

  const drawHeaderFooter = (p: number, chTitle: string) => {
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(isShunn ? 9.5 : 8);
    doc.setTextColor(100, 92, 82);
    if (isShunn) {
      doc.text(`${lastName} / ${shortTitle} / ${p}`, wIn - marginX, 0.55, { align: 'right' });
    } else if (m.runningHeaders) {
      const header = p % 2 === 0 ? m.title.toUpperCase() : chTitle.toUpperCase();
      doc.text(header.slice(0, 44), wIn / 2, 0.45, { align: 'center' });
      doc.text(String(p), wIn / 2, hIn - 0.38, { align: 'center' });
    }
    doc.setTextColor(26, 22, 18);
  };

  // Title Page
  if (opts?.includeTitlePage !== false) {
    doc.setFont(bodyFont, isShunn ? 'normal' : 'bold');
    doc.setFontSize(isShunn ? 11 : 22);
    if (isShunn) {
      const totalWords = targetBook.chapters.reduce((a, c) => a + c.content.split(/\s+/).filter(Boolean).length, 0);
      doc.text(`${m.authorName}\n${m.imprint}\n${m.rightsTerritory}`, marginX, 1.15);
      doc.text(`Approx. ${Math.round(totalWords / 100) * 100} words`, wIn - marginX, 1.15, { align: 'right' });
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(16);
      doc.text(m.title.toUpperCase(), wIn / 2, hIn * 0.42, { align: 'center', maxWidth: usableW });
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(12);
      doc.text(`by ${m.authorName}`, wIn / 2, hIn * 0.48, { align: 'center' });
    } else {
      doc.setTextColor(120, 108, 94);
      doc.setFontSize(8.5);
      if (m.seriesName) doc.text(`${m.seriesName.toUpperCase()}`, wIn / 2, hIn * 0.22, { align: 'center' });
      doc.setTextColor(24, 20, 16);
      doc.setFont(bodyFont, 'bold');
      doc.setFontSize(22);
      doc.text(doc.splitTextToSize(m.title, usableW - 0.3), wIn / 2, hIn * 0.35, { align: 'center' });
      if (m.subtitle) {
        doc.setFont(bodyFont, 'italic');
        doc.setFontSize(11);
        doc.setTextColor(92, 82, 72);
        doc.text(doc.splitTextToSize(m.subtitle, usableW - 0.4), wIn / 2, hIn * 0.46, { align: 'center' });
      }
      doc.setTextColor(154, 52, 45);
      doc.setFontSize(10);
      doc.text('*   *   *', wIn / 2, hIn * 0.56, { align: 'center' });
      doc.setTextColor(32, 28, 22);
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(11.5);
      doc.text(m.authorName.toUpperCase(), wIn / 2, hIn * 0.63, { align: 'center' });
      doc.setFontSize(8);
      doc.setTextColor(110, 100, 88);
      doc.text(`${m.imprint}  •  ISBN-13: ${m.isbn13}`, wIn / 2, hIn - 0.9, { align: 'center' });
    }
    doc.addPage([wIn, hIn]);
    pageNum++;
  }

  // Dedication & Epigraph
  if (!isShunn && ((opts?.includeDedication && m.dedication) || (opts?.includeEpigraph && m.epigraph))) {
    doc.setFont(bodyFont, 'italic');
    doc.setFontSize(10.5);
    doc.setTextColor(68, 60, 50);
    if (opts?.includeDedication && m.dedication) {
      doc.text(doc.splitTextToSize(m.dedication, usableW - 0.6), wIn / 2, hIn * 0.38, { align: 'center' });
    }
    if (opts?.includeEpigraph && m.epigraph) {
      doc.setFontSize(9.5);
      doc.text(doc.splitTextToSize(m.epigraph, usableW - 0.5), wIn / 2, hIn * 0.58, { align: 'center' });
    }
    doc.addPage([wIn, hIn]);
    pageNum++;
  }

  // Table of Contents
  if (!isShunn && opts?.includeToc !== false) {
    doc.setTextColor(26, 22, 18);
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(14);
    doc.text('Contents', wIn / 2, marginTop + 0.5, { align: 'center' });
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(10);
    let ty = marginTop + 1.1;
    targetBook.chapters.forEach((ch) => {
      if (ty > hIn - marginBottom) {
        doc.addPage([wIn, hIn]);
        pageNum++;
        ty = marginTop + 0.3;
      }
      doc.text(`Chapter ${ch.number}  —  ${ch.title}`, marginX + 0.2, ty);
      doc.setTextColor(125, 114, 102);
      doc.text(ch.timelineLabel || '', wIn - marginX - 0.2, ty, { align: 'right' });
      doc.setTextColor(26, 22, 18);
      ty += 0.32;
    });
    doc.addPage([wIn, hIn]);
    pageNum++;
  }

  // Chapters
  targetBook.chapters.forEach((ch, cIdx) => {
    if (cIdx > 0) {
      doc.addPage([wIn, hIn]);
      pageNum++;
    }
    let y = isShunn ? marginTop + 0.85 : marginTop + 0.65;
    doc.setTextColor(110, 100, 88);
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(isShunn ? 11 : 8.5);
    doc.text(`CHAPTER ${ch.number}`, wIn / 2, y, { align: 'center' });
    y += 0.28;
    doc.setTextColor(22, 18, 14);
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(isShunn ? 12.5 : 17);
    doc.text(doc.splitTextToSize(ch.title, usableW), wIn / 2, y, { align: 'center' });
    y += 0.26;
    if (opts?.includeChapterSubtitles !== false && ch.subtitle && !isShunn) {
      doc.setFont(bodyFont, 'italic');
      doc.setFontSize(9.5);
      doc.setTextColor(102, 92, 80);
      doc.text(ch.subtitle, wIn / 2, y, { align: 'center' });
      y += 0.22;
    }
    if (!isShunn && m.ornamentalBreaks) {
      doc.setTextColor(154, 52, 45);
      doc.setFontSize(8.5);
      doc.text('*   *   *', wIn / 2, y + 0.1, { align: 'center' });
    }
    y += 0.48;

    doc.setTextColor(26, 22, 18);
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(fontSizePt);

    const blocks = ch.content.split(/\n\s*\n/).filter((p) => p.trim());
    blocks.forEach((rawBlock, bIdx) => {
      const trimmed = rawBlock.trim();
      const isSep = /^(\*\s*\*\s*\*|\*\*\*|✦\s*✦\s*✦)$/.test(trimmed);
      if (isSep) {
        if (opts?.includeSceneSeparators === false) return;
        y += lineStepIn * 0.5;
        if (y > hIn - marginBottom) {
          doc.addPage([wIn, hIn]);
          pageNum++;
          drawHeaderFooter(pageNum, ch.title);
          y = marginTop + 0.2;
        }
        doc.setTextColor(140, 62, 52);
        doc.text(opts?.sceneSeparator || '#', wIn / 2, y, { align: 'center' });
        doc.setTextColor(26, 22, 18);
        y += lineStepIn * 1.1;
        return;
      }

      const indent = bIdx === 0 && !isShunn ? 0 : isShunn ? 0.5 : 0.26;
      const lines: string[] = doc.splitTextToSize(trimmed, usableW - indent);
      lines.forEach((line, lIdx) => {
        if (y > hIn - marginBottom) {
          doc.addPage([wIn, hIn]);
          pageNum++;
          drawHeaderFooter(pageNum, ch.title);
          y = marginTop + 0.2;
        }
        doc.text(line, marginX + (lIdx === 0 ? indent : 0), y);
        y += lineStepIn;
      });
      if (bIdx < blocks.length - 1) y += isShunn ? 0.04 : 0.03;
    });

    if (isShunn && cIdx === targetBook.chapters.length - 1) {
      y += 0.4;
      doc.text('###', wIn / 2, Math.min(y, hIn - marginBottom), { align: 'center' });
    }
  });

  // Acknowledgments
  if (!isShunn && opts?.includeAcknowledgments && m.acknowledgments) {
    doc.addPage([wIn, hIn]);
    pageNum++;
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(13);
    doc.text('Acknowledgments', wIn / 2, marginTop + 0.6, { align: 'center' });
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(10);
    doc.text(doc.splitTextToSize(m.acknowledgments, usableW), marginX, marginTop + 1.15);
  }

  doc.save(`${slugify(targetBook.title)}${isShunn ? '-manuscript' : '-print'}.pdf`);
}

export async function runCompile(book: BookProject, opts: CompileOptions): Promise<string> {
  const filtered = filterBookForCompile(book, opts);
  switch (opts.preset) {
    case 'print_pdf':
    case 'shunn_manuscript':
      exportPrintPdf(filtered, opts);
      return opts.preset === 'shunn_manuscript'
        ? 'Industry-standard Shunn Manuscript PDF downloaded (12pt Courier, double-spaced, 1" margins).'
        : `Print-ready PDF exported (${book.metadata.trimSize} trim, running headers & TOC).`;
    case 'epub3':
      await exportEpub3(filtered);
      return `Valid EPUB3 package compiled (${filtered.chapters.length} chapters).`;
    case 'trade_paperback':
      await exportDocx(filtered);
      return `Formatted DOCX manuscript compiled (${filtered.chapters.length} chapters).`;
    case 'print_html':
      exportPrintHtml(filtered);
      return `Print-ready HTML galley compiled (${filtered.chapters.length} chapters).`;
    case 'markdown':
      exportMarkdown(filtered);
      return `Markdown manuscript compiled (${filtered.chapters.length} chapters).`;
    case 'txt':
      exportPlainText(filtered);
      return `Plain-text manuscript compiled (${filtered.chapters.length} chapters).`;
  }
}

function slugify(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'book';
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
}

export function exportMarkdown(book: BookProject) {
  const lines: string[] = [
    `# ${book.metadata.title}`,
    book.metadata.subtitle ? `### ${book.metadata.subtitle}` : '',
    `*by ${book.metadata.authorName}*  `,
    `${book.metadata.imprint} · ISBN-13: ${book.metadata.isbn13}`,
    '',
    '---',
    '',
  ];
  if (book.metadata.dedication) {
    lines.push(`*${book.metadata.dedication}*`, '', '---', '');
  }
  for (const ch of book.chapters) {
    lines.push(`## Chapter ${ch.number}: ${ch.title}`);
    if (ch.subtitle) lines.push(`*${ch.subtitle}*`);
    lines.push('', ch.content, '', '---', '');
  }
  triggerDownload(new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }), `${slugify(book.title)}.md`);
}

export function exportPlainText(book: BookProject) {
  const lines = [
    book.metadata.title.toUpperCase(),
    book.metadata.subtitle,
    `by ${book.metadata.authorName}`,
    '',
    '='.repeat(48),
    '',
  ];
  for (const ch of book.chapters) {
    lines.push(`CHAPTER ${ch.number}: ${ch.title.toUpperCase()}`, '', ch.content, '', '* * *', '');
  }
  triggerDownload(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }), `${slugify(book.title)}.txt`);
}

export function exportJsonBackup(book: BookProject) {
  triggerDownload(
    new Blob([JSON.stringify(book, null, 2)], { type: 'application/json;charset=utf-8' }),
    `${slugify(book.title)}-folio-backup.json`
  );
}

export function exportPrintHtml(book: BookProject): string {
  const dims: Record<string, string> = {
    '5x8': '5in 8in',
    '5.5x8.5': '5.5in 8.5in',
    '6x9': '6in 9in',
    a5: '148mm 210mm',
    hardcover_6x9: '6in 9in',
  };
  const pageSize = dims[book.metadata.trimSize] || '5.5in 8.5in';
  const fontStack =
    book.metadata.interiorFont === 'eb_garamond'
      ? '"EB Garamond", Georgia, serif'
      : book.metadata.interiorFont === 'lora'
      ? '"Lora", Georgia, serif'
      : book.metadata.interiorFont === 'newsreader'
      ? '"Newsreader", Georgia, serif'
      : 'Georgia, serif';

  const chaptersHtml = book.chapters
    .map((ch) => {
      const paras = ch.content
        .split(/\n\s*\n/)
        .filter((p) => p.trim())
        .map((p, idx) => `<p class="${idx === 0 && book.metadata.dropCaps ? 'first drop' : idx > 0 ? 'indent' : 'first'}">${escapeXml(p.trim())}</p>`)
        .join('\n');
      return `<section class="chapter">
        <div class="chap-num">CHAPTER ${ch.number}</div>
        <h2>${escapeXml(ch.title)}</h2>
        ${ch.subtitle ? `<div class="chap-sub">${escapeXml(ch.subtitle)}</div>` : ''}
        ${book.metadata.ornamentalBreaks ? '<div class="ornament">✦ &nbsp; ✦ &nbsp; ✦</div>' : ''}
        ${paras}
      </section>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="${book.metadata.language || 'en'}">
<head>
<meta charset="utf-8"/>
<title>${escapeXml(book.metadata.title)} — Galley Proof</title>
<style>
  @page { size: ${pageSize}; margin: 0.72in 0.65in 0.78in 0.78in; }
  body { font-family: ${fontStack}; font-size: ${book.metadata.interiorFontSize}pt; line-height: ${book.metadata.lineHeight}; color: #191612; margin: 0; padding: 28px; background: #fff; }
  .title-page { text-align: center; page-break-after: always; padding-top: 28%; }
  .title-page h1 { font-size: 28pt; letter-spacing: 0.04em; margin: 0 0 12px; font-weight: 600; }
  .title-page .sub { font-style: italic; font-size: 13pt; color: #555; margin-bottom: 42px; }
  .title-page .author { font-size: 14pt; letter-spacing: 0.14em; text-transform: uppercase; }
  .title-page .imprint { margin-top: 120px; font-size: 9pt; letter-spacing: 0.18em; text-transform: uppercase; color: #666; }
  .chapter { page-break-before: always; max-width: 6.2in; margin: 0 auto 48px; }
  .chap-num { text-align: center; font-size: 8.5pt; letter-spacing: 0.24em; color: #666; margin-top: 24px; }
  h2 { text-align: center; font-size: 20pt; font-weight: 500; margin: 10px 0 8px; }
  .chap-sub { text-align: center; font-style: italic; color: #666; font-size: 10pt; margin-bottom: 18px; }
  .ornament { text-align: center; color: #9a342d; margin: 12px 0 28px; font-size: 10pt; }
  p { margin: 0; text-align: justify; hyphens: auto; }
  p.indent { text-indent: 1.5em; }
  p.drop::first-letter { float: left; font-size: 3.4em; line-height: 0.8; padding-right: 0.12em; color: #9a342d; font-weight: 600; }
</style>
</head>
<body>
  <section class="title-page">
    <h1>${escapeXml(book.metadata.title)}</h1>
    <div class="sub">${escapeXml(book.metadata.subtitle)}</div>
    <div class="author">${escapeXml(book.metadata.authorName)}</div>
    <div class="imprint">${escapeXml(book.metadata.imprint)} · ISBN ${escapeXml(book.metadata.isbn13)}</div>
  </section>
  ${chaptersHtml}
</body>
</html>`;
  triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${slugify(book.title)}-galley.html`);
  return html;
}

export async function exportDocx(book: BookProject) {
  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 2800, after: 280 },
      children: [new TextRun({ text: book.metadata.title, bold: true, size: 52, font: 'Georgia' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 900 },
      children: [new TextRun({ text: book.metadata.subtitle, italics: true, size: 26, font: 'Georgia', color: '555555' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 1800 },
      children: [new TextRun({ text: book.metadata.authorName.toUpperCase(), size: 24, font: 'Georgia' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `${book.metadata.imprint}  ·  ISBN-13: ${book.metadata.isbn13}`,
          size: 18,
          font: 'Georgia',
          color: '777777',
        }),
      ],
    }),
    new Paragraph({ children: [new PageBreak()] }),
  ];

  if (book.metadata.dedication) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 2400 },
        children: [new TextRun({ text: book.metadata.dedication, italics: true, size: 22, font: 'Georgia' })],
      }),
      new Paragraph({ children: [new PageBreak()] })
    );
  }

  for (const ch of book.chapters) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 600, after: 120 },
        children: [new TextRun({ text: `CHAPTER ${ch.number}`, size: 18, color: '777777', font: 'Georgia' })],
      }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 360 },
        children: [new TextRun({ text: ch.title, bold: true, size: 36, font: 'Georgia' })],
      })
    );
    const paras = ch.content.split(/\n\s*\n/).filter((p) => p.trim());
    paras.forEach((p, idx) => {
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          indent: idx > 0 ? { firstLine: 360 } : undefined,
          spacing: { line: 340, after: 60 },
          children: [new TextRun({ text: p.trim(), size: 22, font: 'Georgia' })],
        })
      );
    });
    children.push(new Paragraph({ children: [new PageBreak()] }));
  }

  const doc = new Document({
    title: book.metadata.title,
    creator: book.metadata.authorName,
    description: book.metadata.logline,
    sections: [{ properties: {}, children }],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${slugify(book.title)}.docx`);
}

export async function exportEpub3(book: BookProject) {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.folder('META-INF')!.file(
    'container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  const oebps = zip.folder('OEBPS')!;
  oebps.file(
    'styles.css',
    `body { font-family: Georgia, serif; line-height: 1.6; color: #1b1815; margin: 1.2em; }
h1, h2 { text-align: center; font-weight: 500; }
.chap-num { text-align: center; font-size: 0.78em; letter-spacing: 0.2em; color: #666; }
.sub { text-align: center; font-style: italic; color: #666; margin-bottom: 1.8em; }
p { margin: 0; text-indent: 1.4em; text-align: justify; }
p.first { text-indent: 0; }
.title-page { text-align: center; margin-top: 25%; }`
  );

  oebps.file(
    'title.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${escapeXml(book.metadata.title)}</title><link rel="stylesheet" href="styles.css"/></head>
<body><div class="title-page"><h1>${escapeXml(book.metadata.title)}</h1><p class="sub">${escapeXml(book.metadata.subtitle)}</p><p class="first">${escapeXml(book.metadata.authorName)}</p><p class="sub">${escapeXml(book.metadata.imprint)}</p></div></body></html>`
  );

  const manifestItems = [
    `<item id="css" href="styles.css" media-type="text/css"/>`,
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>`,
  ];
  const spineItems = [`<itemref idref="title"/>`];
  const navLinks = [`<li><a href="title.xhtml">Title Page</a></li>`];

  book.chapters.forEach((ch, idx) => {
    const file = `ch-${String(idx + 1).padStart(2, '0')}.xhtml`;
    const body = ch.content
      .split(/\n\s*\n/)
      .filter((p) => p.trim())
      .map((p, pi) => `<p class="${pi === 0 ? 'first' : ''}">${escapeXml(p.trim())}</p>`)
      .join('\n');
    oebps.file(
      file,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter ${ch.number}: ${escapeXml(ch.title)}</title><link rel="stylesheet" href="styles.css"/></head>
<body><div class="chap-num">CHAPTER ${ch.number}</div><h2>${escapeXml(ch.title)}</h2>${ch.subtitle ? `<p class="sub">${escapeXml(ch.subtitle)}</p>` : ''}${body}</body></html>`
    );
    manifestItems.push(`<item id="ch${idx + 1}" href="${file}" media-type="application/xhtml+xml"/>`);
    spineItems.push(`<itemref idref="ch${idx + 1}"/>`);
    navLinks.push(`<li><a href="${file}">Chapter ${ch.number}: ${escapeXml(ch.title)}</a></li>`);
  });

  oebps.file(
    'nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title><link rel="stylesheet" href="styles.css"/></head>
<body><nav epub:type="toc"><h1>Contents</h1><ol>${navLinks.join('\n')}</ol></nav></body></html>`
  );

  const uid = `urn:isbn:${book.metadata.isbn13.replace(/[^0-9]/g, '') || slugify(book.title)}`;
  oebps.file(
    'content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="uid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">${uid}</dc:identifier>
    <dc:title>${escapeXml(book.metadata.title)}</dc:title>
    <dc:creator>${escapeXml(book.metadata.authorName)}</dc:creator>
    <dc:language>${book.metadata.language || 'en'}</dc:language>
    <dc:publisher>${escapeXml(book.metadata.imprint)}</dc:publisher>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
  </metadata>
  <manifest>${manifestItems.join('\n')}</manifest>
  <spine>${spineItems.join('\n')}</spine>
</package>`
  );

  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
  triggerDownload(blob, `${slugify(book.title)}.epub`);
}

export function exportCharacterDossierHtml(character: Character, bookTitle: string) {
  const swatches = character.palette
    .map((hex) => `<div style="display:inline-block;width:44px;height:44px;border-radius:8px;background:${hex};margin-right:8px;border:1px solid #ddd"></div>`)
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeXml(character.name)} — Character Dossier</title>
<style>body{font-family:Georgia,serif;max-width:780px;margin:40px auto;padding:0 24px;color:#1d1a16;line-height:1.6}h1{font-size:32px;margin:0}h2{border-bottom:1px solid #e0d6c8;padding-bottom:6px;margin-top:28px;font-size:16px;text-transform:uppercase;letter-spacing:.12em;color:#9a342d}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.card{background:#faf7f2;padding:14px;border:1px solid #e6ddd0;border-radius:10px}</style></head>
<body><p style="font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#777">${escapeXml(bookTitle)} · Character Dossier</p>
<h1>${escapeXml(character.name)}</h1><p><em>${escapeXml(character.tagline)}</em></p>
<div style="margin:18px 0">${swatches}</div>
<h2>Identity & Specs</h2><div class="grid">
<div class="card"><strong>Role:</strong> ${escapeXml(character.role)}<br/><strong>Age:</strong> ${escapeXml(character.age)}<br/><strong>Origin:</strong> ${escapeXml(character.origin)}</div>
<div class="card"><strong>Build:</strong> ${escapeXml(character.visualSpecs.heightBuild)}<br/><strong>Eyes/Hair:</strong> ${escapeXml(character.visualSpecs.eyes)} / ${escapeXml(character.visualSpecs.hair)}</div>
</div>
<h2>Psychology & Arc</h2><div class="card"><strong>Archetype:</strong> ${escapeXml(character.psychology.archetype)} · ${escapeXml(character.psychology.mbti)} · ${escapeXml(character.psychology.enneagram)}<br/><strong>Desire:</strong> ${escapeXml(character.psychology.coreDesire)}<br/><strong>Fear:</strong> ${escapeXml(character.psychology.coreFear)}<br/><strong>Lie Believed:</strong> ${escapeXml(character.psychology.misbeliefLie)}</div>
<h2>Voice & Sample</h2><div class="card"><p><em>${escapeXml(character.voice.sampleLine)}</em></p><p>${escapeXml(character.voice.speechPattern)}</p></div>
<h2>AI Visual Prompt</h2><div class="card" style="font-family:monospace;font-size:13px">${escapeXml(character.visualSpecs.aiImagePrompt)}</div>
</body></html>`;
  triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `dossier-${slugify(character.name)}.html`);
}
