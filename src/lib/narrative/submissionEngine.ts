// Live Query, Synopsis, Jacket Blurb & Watermarked ARC PDF Generator
import { jsPDF } from 'jspdf';
import { BookProject } from '../../types';

export interface SubmissionKit {
  hookLine: string;
  queryLetter: string;
  synopsisOnePage: string;
  jacketBlurb: string;
  bisacSuggestions: string[];
  compSuggestions: string[];
  wordCount: number;
}

function totalBookWords(book: BookProject): number {
  return book.chapters.reduce((sum, ch) => {
    const txt = ch.scenes && ch.scenes.length > 0 ? ch.scenes.map((s) => s.content).join(' ') : ch.content;
    return sum + (txt.trim() ? txt.trim().split(/\s+/).filter(Boolean).length : 0);
  }, 0);
}

function stripEndPunct(s: string): string {
  return s.trim().replace(/[.!?;,\s]+$/, '');
}

function ensureSentence(s: string): string {
  const t = s.trim();
  if (!t) return '';
  return /[.!?][”"’')]*$/.test(t) ? t : `${t}.`;
}

export function buildSubmissionKit(book: BookProject): SubmissionKit {
  const wc = totalBookWords(book);
  const roundedWc = Math.max(wc, book.targetTotalWords || 85000);
  const lead = book.characters.find((c) => c.role === 'protagonist') || book.characters[0];
  const antagonist = book.characters.find((c) => c.role === 'antagonist');
  const firstCh = book.chapters[0];
  const lastCh = book.chapters[book.chapters.length - 1];
  const comps = book.metadata.compTitles.length
    ? book.metadata.compTitles
    : ['Piranesi by Susanna Clarke', 'The City & The City by China Miéville'];
  const bisac = book.metadata.bisacCodes.length
    ? book.metadata.bisacCodes
    : ['FIC009000 — Fiction / Fantasy / General', 'FIC030000 — Fiction / Thrillers / Suspense'];

  const leadDesire = lead ? stripEndPunct(lead.psychology.coreDesire).replace(/^([A-Z])(?=[a-z])/, (m) => m.toLowerCase()) : '';
  const desirePhrase = leadDesire
    ? (/^to\s+/i.test(leadDesire) ? `the drive ${leadDesire}` : leadDesire)
    : 'a desperate truth';
  const antagonistTagline = antagonist ? stripEndPunct(antagonist.tagline).replace(/^([A-Z])(?=[a-z])/, (m) => m.toLowerCase()) : '';
  const antagonistClause = antagonist
    ? (/^(a|an|the)\s+/i.test(antagonistTagline)
      ? `Standing in the way is ${antagonist.name}, ${antagonistTagline}.`
      : `Standing in the way is ${antagonist.name}, who ${antagonistTagline}.`)
    : '';

  const hookLine = lead
    ? `When ${lead.name} uncovers a buried anomaly in ${book.title}, ${desirePhrase} collides with ${antagonist ? `${antagonist.name}'s quiet machinery of control` : 'a secret built to swallow the truth'}.`
    : `${book.title}: a ${book.genre.toLowerCase()} where every memory leaves a physical wake.`;

  const wcText = roundedWc.toLocaleString();
  const wcArticle = /^(8|(?:11|18)(?:,000)?(?:\D|$))/.test(wcText) ? 'an' : 'a';
  const queryLetter = [
    `Dear [Agent / Editor Name],`,
    ``,
    `I am pleased to submit ${book.title.toUpperCase()}${book.subtitle ? `: ${book.subtitle}` : ''}, ${wcArticle} ${wcText}-word ${book.genre.toLowerCase()} novel complete in ${book.chapters.length} planned sections, with strong crossover appeal for readers of ${comps.slice(0, 2).join(' and ')}.`,
    ``,
    `${hookLine}`,
    ``,
    firstCh ? `The story opens in "${firstCh.title}" — ${ensureSentence(firstCh.synopsis)}` : '',
    lead ? `To survive, ${lead.name} (${lead.occupation}) must confront a painful truth: ${ensureSentence(lead.psychology.misbeliefLie)}` : '',
    antagonistClause,
    ``,
    `Thank you for your time and consideration. The complete manuscript is available upon request, and a formatted Advance Reader Copy is ready for review.`,
    ``,
    `Warm regards,`,
    `${book.metadata.authorName}`,
    `${book.metadata.imprint}`,
  ].filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');

  const synopsisOnePage = [
    `${book.title.toUpperCase()} — One-Page Synopsis`,
    `${book.genre} · Target ${roundedWc.toLocaleString()} words · By ${book.metadata.authorName}`,
    ``,
    ...book.chapters.map((ch) => `Chapter ${ch.number}: ${ch.title}\n${ch.synopsis || 'Continues the narrative arc and escalates stakes.'}`),
    ``,
    lastCh ? `Resolution Direction: Culminating past "${lastCh.title}", all threads converge on the central moral choice.` : '',
  ].join('\n\n');

  const jacketBlurb = [
    hookLine,
    ``,
    book.pitchDeckNote || firstCh?.synopsis || book.subtitle,
    ``,
    `Taut, atmospheric, and deeply human, ${book.title} explores what we owe to the truth when forgetting is easier than surviving it.`,
  ].join('\n');

  return {
    hookLine,
    queryLetter,
    synopsisOnePage,
    jacketBlurb,
    bisacSuggestions: bisac,
    compSuggestions: comps,
    wordCount: wc,
  };
}

export function exportWatermarkedArcPdf(
  book: BookProject,
  recipientName: string,
  recipientEmail: string,
  maxChapters = 0,
): string {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 64;
  const dateStr = new Date().toISOString().slice(0, 10);
  const trackingId = `ARC-${book.title.replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase()}-${Date.now().toString(36).slice(-5).toUpperCase()}`;

  const stampPage = (pageNum: number) => {
    doc.saveGraphicsState();
    doc.setTextColor(180, 145, 138);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(34);
    try {
      const GState = (doc as any).GState;
      if (GState) doc.setGState(new GState({ opacity: 0.16 }));
    } catch {
      // Fallback light color if GState unavailable
    }
    doc.text('ADVANCE READER COPY', pageW / 2, pageH / 2 + 20, { align: 'center', angle: 34 });
    doc.setFontSize(14);
    doc.text('UNCORRECTED PROOF · NOT FOR SALE', pageW / 2, pageH / 2 + 52, { align: 'center', angle: 34 });
    doc.restoreGraphicsState();

    // Footer stamp
    doc.setDrawColor(215, 206, 192);
    doc.line(margin, pageH - 42, pageW - margin, pageH - 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 110, 98);
    const stamp = `Prepared exclusively for ${recipientName || 'Reviewer'}${recipientEmail ? ` (${recipientEmail})` : ''} · ${trackingId} · ${dateStr}`;
    doc.text(stamp, margin, pageH - 28);
    doc.text(`p. ${pageNum}`, pageW - margin, pageH - 28, { align: 'right' });
  };

  // Title / ARC Cover Page
  doc.setFillColor(248, 244, 236);
  doc.rect(0, 0, pageW, pageH, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(154, 52, 45);
  doc.text('ADVANCE READER COPY · UNCORRECTED GALLEY PROOF', pageW / 2, 130, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(34);
  doc.setTextColor(32, 26, 22);
  doc.text(doc.splitTextToSize(book.title, pageW - margin * 2), pageW / 2, 220, { align: 'center' });

  if (book.subtitle) {
    doc.setFont('times', 'italic');
    doc.setFontSize(15);
    doc.setTextColor(92, 82, 72);
    doc.text(doc.splitTextToSize(book.subtitle, pageW - margin * 2), pageW / 2, 285, { align: 'center' });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(48, 40, 34);
  doc.text(`by ${book.metadata.authorName}`, pageW / 2, 360, { align: 'center' });

  doc.setDrawColor(154, 52, 45);
  doc.line(pageW / 2 - 48, 385, pageW / 2 + 48, 385);

  doc.setFontSize(10);
  doc.setTextColor(95, 86, 76);
  doc.text([
    `Imprint: ${book.metadata.imprint || 'FOLIO Press'}`,
    `Genre: ${book.genre}`,
    book.metadata.isbn13 ? `ISBN-13: ${book.metadata.isbn13}` : 'ISBN-13: Pending',
    `Tracking ID: ${trackingId}`,
    `Issued to: ${recipientName || 'Review Recipient'}${recipientEmail ? ` <${recipientEmail}>` : ''}`,
    `Issued on: ${dateStr}`,
  ], pageW / 2, 430, { align: 'center', lineHeightFactor: 1.8 });

  doc.setFontSize(8.5);
  doc.setTextColor(125, 115, 102);
  doc.text(
    doc.splitTextToSize(
      'This personalized proof copy is watermarked for pre-publication editorial or reviewer reading only. Do not distribute, upload, or quote from uncorrected text without checking against the finished edition.',
      pageW - margin * 2.5,
    ),
    pageW / 2,
    625,
    { align: 'center', lineHeightFactor: 1.45 },
  );

  // Chapters
  const chapters = maxChapters > 0 ? book.chapters.slice(0, maxChapters) : book.chapters;
  let pageNum = 1;

  for (const ch of chapters) {
    doc.addPage();
    pageNum++;
    let y = 84;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(154, 52, 45);
    doc.text(`${ch.partTitle || 'MANUSCRIPT'} · CHAPTER ${ch.number}`, pageW / 2, y, { align: 'center' });
    y += 26;
    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(32, 26, 22);
    doc.text(ch.title, pageW / 2, y, { align: 'center' });
    y += 38;

    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(40, 35, 30);

    const prose = ch.scenes && ch.scenes.length > 0 ? ch.scenes.map((s) => s.content).join('\n\n* * *\n\n') : ch.content;
    const paragraphs = prose.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

    for (const para of paragraphs) {
      const wrapped = doc.splitTextToSize(para, pageW - margin * 2);
      for (const line of wrapped) {
        if (y > pageH - 68) {
          stampPage(pageNum);
          doc.addPage();
          pageNum++;
          y = 74;
          doc.setFont('times', 'normal');
          doc.setFontSize(11);
          doc.setTextColor(40, 35, 30);
        }
        doc.text(line, margin, y);
        y += 16.5;
      }
      y += 9;
    }
    stampPage(pageNum);
  }

  const safeSlug = book.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'manuscript';
  const filename = `${safeSlug}-${trackingId}.pdf`;
  doc.save(filename);
  return filename;
}
