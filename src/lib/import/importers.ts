import JSZip from 'jszip';
import {
  ArcReviewer,
  BookProject,
  Chapter,
  ChapterStatus,
  Character,
  CodexCategory,
  CodexEntry,
  PipelineTask,
  StoryBeat,
  StoryFramework,
} from '../../types';
import { countWords } from '../../data/seedData';
import { hydrateBook } from '../scenes';

export interface ImportedChapterDraft {
  title: string;
  content: string;
  wordCount: number;
  partTitle?: string;
}

export interface ParsedManuscript {
  title: string;
  author: string;
  format: string;
  chapters: ImportedChapterDraft[];
  totalWords: number;
}

export type ImportKind = 'manuscript' | 'book' | 'characters' | 'codex' | 'tasks' | 'arcs' | 'beats';

const PALETTE_SWATCHES = [
  ['#2b2d42', '#8d99ae', '#edf2f4', '#9a342d', '#c59247'],
  ['#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#6b4226'],
  ['#3c2f2f', '#4b3832', '#be9b7b', '#854442', '#fff4e6'],
  ['#1d3557', '#457b9d', '#a8dadc', '#f1faee', '#9a342d'],
  ['#2d3a3a', '#4d6a6d', '#c1b4ae', '#a87528', '#1f2421'],
];

const CODEX_COLOR_MAP: Record<CodexCategory, string> = {
  location: '#2b7a78',
  faction: '#9a342d',
  system: '#6b4c9a',
  artifact: '#a87528',
  culture: '#4f7a5b',
  history: '#5c554c',
  glossary: '#3b6a9a',
};

function cleanTitleFromFilename(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (m) => m.toUpperCase()) || 'Imported Manuscript';
}

function makeUid(prefix: string, idx: number): string {
  return `${prefix}-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
}

function stripBom(s: string): string {
  return s.replace(/^\uFEFF/, '');
}

/**
 * RFC 4180-compatible CSV parser (supports quoted fields, escaped quotes, embedded newlines).
 */
export function parseCsv(rawText: string): Array<Record<string, string>> {
  const text = stripBom(rawText).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  return rows.slice(1).map((vals) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = (vals[idx] ?? '').trim();
    });
    return obj;
  });
}

function splitList(raw?: string | string[]): string[] {
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
  if (!raw) return [];
  return String(raw)
    .split(/[;|,]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function pickField(obj: Record<string, any>, keys: string[]): string {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') {
      return String(obj[k]).trim();
    }
    const lower = k.toLowerCase();
    for (const actual of Object.keys(obj)) {
      if (actual.toLowerCase() === lower && obj[actual] !== undefined && obj[actual] !== null && String(obj[actual]).trim() !== '') {
        return String(obj[actual]).trim();
      }
    }
  }
  return '';
}

function normalizeChapterHeading(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 90) return false;
  if (/^#{1,2}\s+\S+/.test(t)) return true;
  if (/^(chapter|prologue|epilogue|interlude|act|book|part)\s+([0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(t)) {
    return true;
  }
  if (/^(prologue|epilogue)$/i.test(t)) return true;
  return false;
}

function stripHeadingPrefix(line: string): string {
  return line.replace(/^#{1,6}\s+/, '').trim();
}

/**
 * Splits plain text or Markdown into chapters when headings are present.
 */
export function parseManuscriptText(rawText: string, fallbackTitle = 'Imported Draft', format = 'TXT / MD'): ParsedManuscript {
  const clean = stripBom(rawText).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!clean) {
    return { title: fallbackTitle, author: 'Author', format, chapters: [], totalWords: 0 };
  }

  const lines = clean.split('\n');
  const chapters: ImportedChapterDraft[] = [];
  let curTitle = '';
  let curPart = 'Part I';
  let curLines: string[] = [];

  const flush = () => {
    const body = curLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!body) return;
    const title = curTitle || `Chapter ${chapters.length + 1}`;
    chapters.push({ title, content: body, wordCount: countWords(body), partTitle: curPart });
    curLines = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^part\s+([0-9]+|[ivxlcdm]+|one|two|three|four)\b/i.test(trimmed) && trimmed.length < 60 && curLines.length === 0) {
      curPart = trimmed.replace(/^#{1,6}\s+/, '');
      continue;
    }
    if (normalizeChapterHeading(trimmed)) {
      if (curLines.some((l) => l.trim().length > 0)) {
        flush();
      }
      curTitle = stripHeadingPrefix(trimmed);
    } else {
      curLines.push(line);
    }
  }
  flush();

  if (chapters.length === 0) {
    chapters.push({ title: fallbackTitle, content: clean, wordCount: countWords(clean), partTitle: 'Part I' });
  }

  return {
    title: fallbackTitle,
    author: 'Author',
    format,
    chapters,
    totalWords: chapters.reduce((acc, c) => acc + c.wordCount, 0),
  };
}

function extractTextFromHtml(html: string): { title: string; chapters: ImportedChapterDraft[] } {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, noscript, nav').forEach((el) => el.remove());
  const docTitle = doc.querySelector('title')?.textContent?.trim() || '';

  const blocks = Array.from(doc.body.querySelectorAll('h1, h2, h3, p, blockquote, li'));
  if (blocks.length === 0) {
    const plain = (doc.body.textContent || '').trim();
    return {
      title: docTitle,
      chapters: plain ? [{ title: docTitle || 'Chapter 1', content: plain, wordCount: countWords(plain), partTitle: 'Part I' }] : [],
    };
  }

  const chapters: ImportedChapterDraft[] = [];
  let curTitle = '';
  let curParas: string[] = [];
  const flush = () => {
    const content = curParas.join('\n\n').trim();
    if (!content) return;
    chapters.push({ title: curTitle || `Chapter ${chapters.length + 1}`, content, wordCount: countWords(content), partTitle: 'Part I' });
    curParas = [];
  };

  for (const el of blocks) {
    const tag = el.tagName.toLowerCase();
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (tag === 'h1' || tag === 'h2') {
      if (curParas.length > 0) flush();
      curTitle = text;
    } else if (tag === 'blockquote') {
      curParas.push(`“${text}”`);
    } else {
      curParas.push(text);
    }
  }
  flush();

  return { title: docTitle, chapters };
}

/**
 * Browser-native DOCX parser via JSZip + XML DOMParser (reads word/document.xml & core metadata).
 */
async function parseDocxBuffer(buf: ArrayBuffer, filename: string): Promise<ParsedManuscript> {
  const zip = await JSZip.loadAsync(buf);
  const docFile = zip.file('word/document.xml');
  if (!docFile) throw new Error('Invalid .docx file: missing word/document.xml.');

  let title = cleanTitleFromFilename(filename);
  let author = 'Author';
  const coreFile = zip.file('docProps/core.xml');
  if (coreFile) {
    const coreXml = await coreFile.async('text');
    const coreDoc = new DOMParser().parseFromString(coreXml, 'application/xml');
    const dcTitle = coreDoc.getElementsByTagName('dc:title')[0]?.textContent?.trim();
    const dcCreator = coreDoc.getElementsByTagName('dc:creator')[0]?.textContent?.trim();
    if (dcTitle) title = dcTitle;
    if (dcCreator) author = dcCreator;
  }

  const xml = await docFile.async('text');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const paras = Array.from(doc.getElementsByTagName('w:p'));

  const chapters: ImportedChapterDraft[] = [];
  let curTitle = '';
  let curParas: string[] = [];

  const flush = () => {
    const body = curParas.join('\n\n').trim();
    if (!body) return;
    chapters.push({ title: curTitle || `Chapter ${chapters.length + 1}`, content: body, wordCount: countWords(body), partTitle: 'Part I' });
    curParas = [];
  };

  for (const p of paras) {
    const styleEl = p.getElementsByTagName('w:pStyle')[0];
    const styleVal = (styleEl?.getAttribute('w:val') || '').toLowerCase();
    const textNodes = Array.from(p.getElementsByTagName('w:t'));
    const text = textNodes.map((n) => n.textContent || '').join('').replace(/\s+/g, ' ').trim();
    if (!text) continue;

    const isHeading =
      styleVal.includes('heading1') ||
      styleVal === 'title' ||
      styleVal.includes('heading 1') ||
      (styleVal.includes('heading2') && /^chapter\b/i.test(text)) ||
      normalizeChapterHeading(text);

    if (isHeading && text.length < 110) {
      if (styleVal === 'title' && chapters.length === 0 && curParas.length === 0) {
        title = text;
        continue;
      }
      if (curParas.length > 0) flush();
      curTitle = stripHeadingPrefix(text);
    } else {
      curParas.push(text);
    }
  }
  flush();

  if (chapters.length === 0) {
    throw new Error('No readable text paragraphs found inside .docx document.');
  }

  return {
    title,
    author,
    format: 'DOCX',
    chapters,
    totalWords: chapters.reduce((acc, c) => acc + c.wordCount, 0),
  };
}

/**
 * Browser-native EPUB3 parser via JSZip (reads container.xml → OPF spine → XHTML chapters).
 */
async function parseEpubBuffer(buf: ArrayBuffer, filename: string): Promise<ParsedManuscript> {
  const zip = await JSZip.loadAsync(buf);
  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) throw new Error('Invalid .epub archive: missing META-INF/container.xml.');
  const containerXml = await containerFile.async('text');
  const containerDoc = new DOMParser().parseFromString(containerXml, 'application/xml');
  const opfPath = containerDoc.getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
  if (!opfPath) throw new Error('Invalid .epub: could not locate OPF package manifest.');

  const opfFile = zip.file(opfPath);
  if (!opfFile) throw new Error(`Invalid .epub: missing ${opfPath}.`);
  const opfXml = await opfFile.async('text');
  const opfDoc = new DOMParser().parseFromString(opfXml, 'application/xml');
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';

  const title = opfDoc.getElementsByTagName('dc:title')[0]?.textContent?.trim() || cleanTitleFromFilename(filename);
  const author = opfDoc.getElementsByTagName('dc:creator')[0]?.textContent?.trim() || 'Author';

  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
  for (const item of Array.from(opfDoc.getElementsByTagName('item'))) {
    const id = item.getAttribute('id') || '';
    const href = item.getAttribute('href') || '';
    manifest.set(id, {
      href,
      mediaType: item.getAttribute('media-type') || '',
      properties: item.getAttribute('properties') || '',
    });
  }

  const spineIds = Array.from(opfDoc.getElementsByTagName('itemref')).map((r) => r.getAttribute('idref') || '');
  const chapters: ImportedChapterDraft[] = [];

  for (const idref of spineIds) {
    const item = manifest.get(idref);
    if (!item || !item.href || item.properties.includes('nav')) continue;
    const fullHref = decodeURIComponent(item.href.startsWith('/') ? item.href.slice(1) : opfDir + item.href);
    const chFile = zip.file(fullHref) || zip.file(decodeURIComponent(item.href));
    if (!chFile) continue;
    const html = await chFile.async('text');
    const extracted = extractTextFromHtml(html);
    for (const c of extracted.chapters) {
      const normalizedTitle = (c.title === 'Chapter 1' && extracted.title ? extracted.title : c.title).trim();
      const isBoilerplate = /^(cover|copyright|table of contents|contents|toc)$/i.test(normalizedTitle);
      if (c.wordCount >= 4 && !isBoilerplate) {
        chapters.push({
          ...c,
          title: normalizedTitle,
        });
      }
    }
  }

  if (chapters.length === 0) {
    throw new Error('No readable story chapters found inside this EPUB.');
  }

  return {
    title,
    author,
    format: 'EPUB',
    chapters,
    totalWords: chapters.reduce((acc, c) => acc + c.wordCount, 0),
  };
}

/**
 * Main manuscript importer: supports .docx, .epub, .pdf, .md, .txt, .html
 */
export async function parseManuscriptFile(file: File): Promise<ParsedManuscript> {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'docx') {
    return parseDocxBuffer(await file.arrayBuffer(), file.name);
  }
  if (ext === 'epub') {
    return parseEpubBuffer(await file.arrayBuffer(), file.name);
  }
  if (ext === 'pdf') {
    const { parsePdfFile } = await import('./pdf');
    const parsed = await parsePdfFile(file);
    const chapters: ImportedChapterDraft[] = parsed.chapters.map((chapter) => ({
      title: chapter.title,
      content: chapter.content,
      wordCount: countWords(chapter.content),
    }));
    return {
      title: parsed.title || cleanTitleFromFilename(file.name),
      author: parsed.author || 'Author',
      format: 'PDF',
      chapters,
      totalWords: chapters.reduce((acc, c) => acc + c.wordCount, 0),
    };
  }
  const text = await file.text();
  if (ext === 'html' || ext === 'htm') {
    const parsed = extractTextFromHtml(text);
    const chapters = parsed.chapters.length > 0 ? parsed.chapters : parseManuscriptText(text, cleanTitleFromFilename(file.name), 'HTML').chapters;
    return {
      title: parsed.title || cleanTitleFromFilename(file.name),
      author: 'Author',
      format: 'HTML',
      chapters,
      totalWords: chapters.reduce((acc, c) => acc + c.wordCount, 0),
    };
  }
  return parseManuscriptText(text, cleanTitleFromFilename(file.name), ext === 'md' || ext === 'markdown' ? 'Markdown' : 'TXT');
}

/**
 * Creates a full hydrated BookProject from a ParsedManuscript.
 */
export function buildBookFromManuscript(parsed: ParsedManuscript, authorFallback = 'Author'): BookProject {
  const now = new Date().toISOString();
  const bookId = makeUid('book', 0);
  const targetTotalWords = Math.max(25000, Math.ceil((parsed.totalWords * 1.15) / 5000) * 5000);
  const chapters: Chapter[] = parsed.chapters.map((ch, idx) => ({
    id: makeUid('ch', idx),
    partTitle: ch.partTitle || 'Part I',
    number: idx + 1,
    title: ch.title || `Chapter ${idx + 1}`,
    timelineLabel: `Chapter ${idx + 1}`,
    targetWords: Math.max(1500, ch.wordCount),
    status: 'drafting',
    tensionScore: 5,
    synopsis: '',
    notes: '',
    content: ch.content,
    characterIds: [],
    codexIds: [],
    snapshots: [],
    updatedAt: now,
  }));

  const authorName = parsed.author && parsed.author !== 'Author' ? parsed.author : authorFallback;
  return hydrateBook({
    id: bookId,
    title: parsed.title || 'Imported Book',
    subtitle: `Imported from ${parsed.format} (${chapters.length} chapters)`,
    genre: 'Literary Fiction',
    targetTotalWords,
    portfolioStatus: 'drafting',
    coverStyle: 'minimal_typographic',
    createdAt: now,
    updatedAt: now,
    team: [
      {
        id: 'tm-author',
        name: authorName,
        initials: authorName.split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase() || 'AU',
        role: 'author',
        roleLabel: 'Lead Author',
        email: 'author@example.com',
        color: '#9a342d',
        permissions: ['*'],
        status: 'online',
        bio: 'Project lead author.',
      },
    ],
    chapters,
    activeFramework: 'three_act',
    storyBeats: [],
    plotThreads: [],
    timelineEvents: [],
    characters: [],
    codex: [],
    comments: [],
    suggestions: [],
    pipelineTasks: [],
    metadata: {
      title: parsed.title || 'Imported Book',
      subtitle: '',
      seriesName: '',
      seriesVolume: '',
      authorName,
      imprint: 'Independent Press',
      coverUrl: '',
      coverThemeColor: '#9a342d',
      isbn13: '',
      isbn10: '',
      asin: '',
      lccn: '',
      bisacCodes: [],
      keywords: [],
      language: 'en-US',
      targetAudience: 'Adult',
      compTitles: [],
      edition: 'First Edition',
      copyrightYear: new Date().getFullYear(),
      pubDate: '',
      rightsTerritory: 'World English',
      logline: '',
      backCoverBlurb: '',
      authorBio: '',
      queryLetter: '',
      dedication: '',
      epigraph: '',
      acknowledgments: '',
      trimSize: '5.5x8.5',
      paperStock: 'cream',
      interiorFont: 'eb_garamond',
      interiorFontSize: 11,
      lineHeight: 1.45,
      dropCaps: true,
      runningHeaders: true,
      ornamentalBreaks: true,
      listPricePrint: 16.99,
      listPriceEbook: 4.99,
      listPriceAudio: 19.95,
      projectedPrintUnits: 1500,
      projectedEbookUnits: 3000,
      projectedAudioUnits: 500,
      advanceAmount: 0,
      royaltyRatePrint: 10,
      royaltyRateEbook: 35,
      royaltyRateAudio: 25,
      arcReviewers: [],
      checklist: [],
    },
    aiHistory: [],
    velocity: [],
  });
}

function normalizeCharRole(raw: string): Character['role'] {
  const v = raw.toLowerCase();
  if (v.includes('protag') || v.includes('lead') || v.includes('hero')) return 'protagonist';
  if (v.includes('antag') || v.includes('villain')) return 'antagonist';
  if (v.includes('mentor') || v.includes('guide')) return 'mentor';
  if (v.includes('ally') || v.includes('sidekick') || v.includes('partner')) return 'ally';
  if (v.includes('foil') || v.includes('rival')) return 'foil';
  return 'supporting';
}

function normalizeCharStatus(raw: string): Character['status'] {
  const v = raw.toLowerCase();
  if (v.includes('dead') || v.includes('deceas')) return 'deceased';
  if (v.includes('trans')) return 'transformed';
  if (v.includes('unk') || v.includes('miss')) return 'unknown';
  return 'alive';
}

export function parseCharactersImport(rawText: string, filename = 'characters.csv'): Character[] {
  const isJson = filename.toLowerCase().endsWith('.json') || rawText.trim().startsWith('[') || rawText.trim().startsWith('{');
  let records: Array<Record<string, any>> = [];
  if (isJson) {
    const parsed = JSON.parse(stripBom(rawText));
    records = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.characters) ? parsed.characters : [];
  } else {
    records = parseCsv(rawText);
  }
  return records
    .map((r, idx): Character | null => {
      const name = pickField(r, ['name', 'character', 'character_name', 'full_name']);
      if (!name) return null;
      const palette = PALETTE_SWATCHES[idx % PALETTE_SWATCHES.length];
      return {
        id: makeUid('char', idx),
        name,
        aliases: splitList(r.aliases || r.alias || r.nicknames),
        role: normalizeCharRole(pickField(r, ['role', 'archetype_role'])),
        tagline: pickField(r, ['tagline', 'logline', 'hook', 'summary']),
        age: pickField(r, ['age']),
        occupation: pickField(r, ['occupation', 'job', 'title']),
        origin: pickField(r, ['origin', 'hometown', 'homeland']),
        status: normalizeCharStatus(pickField(r, ['status'])),
        portraitUrl: pickField(r, ['portraiturl', 'portrait_url', 'image']),
        personalityTraits: splitList(r.personalitytraits || r.traits),
        flaws: splitList(r.flaws),
        virtues: splitList(r.virtues),
        accentColor: palette[3],
        palette,
        visualSpecs: {
          heightBuild: pickField(r, ['height', 'build', 'height_build']),
          hair: pickField(r, ['hair']),
          eyes: pickField(r, ['eyes']),
          distinguishingMarks: pickField(r, ['marks', 'distinguishing_marks', 'scars']),
          wardrobeSignature: pickField(r, ['wardrobe', 'outfit', 'wardrobe_signature']),
          silhouetteNotes: '',
          artStylePrompt: 'Warm painterly editorial portrait, soft chiaroscuro',
          aiImagePrompt: '',
        },
        visualReferences: [],
        psychology: {
          archetype: pickField(r, ['archetype']),
          mbti: pickField(r, ['mbti']),
          enneagram: pickField(r, ['enneagram']),
          coreDesire: pickField(r, ['desire', 'core_desire', 'goal']),
          coreFear: pickField(r, ['fear', 'core_fear']),
          ghostWound: pickField(r, ['wound', 'ghost_wound']),
          misbeliefLie: pickField(r, ['lie', 'misbelief']),
          truthNeeded: pickField(r, ['truth']),
          arcType: 'positive',
          arcSummary: pickField(r, ['arc', 'arc_summary']),
          moralAlignment: pickField(r, ['alignment']),
        },
        voice: {
          speechPattern: pickField(r, ['speech', 'speech_pattern', 'voice']),
          vocabularyLevel: pickField(r, ['vocabulary']),
          verbalTics: pickField(r, ['tics', 'catchphrase']),
          sampleLine: pickField(r, ['sample_line', 'quote', 'dialogue']),
        },
        relationships: [],
        bio: pickField(r, ['bio', 'backstory', 'description']),
        notes: pickField(r, ['notes']),
      };
    })
    .filter((c): c is Character => Boolean(c));
}

function normalizeCodexCat(raw: string): CodexCategory {
  const v = raw.toLowerCase();
  if (v.includes('loc') || v.includes('place') || v.includes('city') || v.includes('world') || v.includes('setting')) return 'location';
  if (v.includes('fact') || v.includes('org') || v.includes('guild') || v.includes('house') || v.includes('group')) return 'faction';
  if (v.includes('sys') || v.includes('magic') || v.includes('tech') || v.includes('rule') || v.includes('science')) return 'system';
  if (v.includes('art') || v.includes('item') || v.includes('relic') || v.includes('prop') || v.includes('weapon')) return 'artifact';
  if (v.includes('cult') || v.includes('custom') || v.includes('relig')) return 'culture';
  if (v.includes('hist') || v.includes('event') || v.includes('lore') || v.includes('era')) return 'history';
  return 'glossary';
}

export function parseCodexImport(rawText: string, filename = 'codex.csv'): Array<Omit<CodexEntry, 'id'>> {
  const isJson = filename.toLowerCase().endsWith('.json') || rawText.trim().startsWith('[') || rawText.trim().startsWith('{');
  let records: Array<Record<string, any>> = [];
  if (isJson) {
    const parsed = JSON.parse(stripBom(rawText));
    records = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.codex) ? parsed.codex : Array.isArray(parsed?.entries) ? parsed.entries : [];
  } else {
    records = parseCsv(rawText);
  }
  return records
    .map((r): Omit<CodexEntry, 'id'> | null => {
      const name = pickField(r, ['name', 'title', 'entry', 'term']);
      if (!name) return null;
      const category = normalizeCodexCat(pickField(r, ['category', 'type', 'kind']));
      return {
        name,
        category,
        summary: pickField(r, ['summary', 'short_description', 'tagline', 'definition']),
        details: pickField(r, ['details', 'description', 'body', 'lore', 'notes']),
        tags: splitList(r.tags),
        relatedIds: [],
        pronunciation: pickField(r, ['pronunciation']) || undefined,
        era: pickField(r, ['era', 'period']) || undefined,
        color: CODEX_COLOR_MAP[category],
        spellcheckSafe: String(r.spellchecksafe ?? r.spellcheck_safe ?? 'true').toLowerCase() !== 'false',
      };
    })
    .filter((e): e is Omit<CodexEntry, 'id'> => Boolean(e));
}

function normalizeStage(raw: string): ChapterStatus {
  const v = raw.toLowerCase().replace(/[\s-]+/g, '_');
  const map: Record<string, ChapterStatus> = {
    concept: 'concept',
    backlog: 'concept',
    todo: 'outline',
    outline: 'outline',
    drafting: 'drafting',
    in_progress: 'drafting',
    first_draft: 'first_draft',
    dev_edit: 'dev_edit',
    in_review: 'dev_edit',
    revision: 'revision',
    line_edit: 'line_edit',
    copyedit: 'copyedit',
    proofread: 'proofread',
    typeset: 'typeset',
    ready: 'ready',
    done: 'ready',
    published: 'published',
  };
  return map[v] || 'drafting';
}

function normalizePriority(raw: string): PipelineTask['priority'] {
  const v = raw.toLowerCase();
  if (v === '1' || v.includes('urg') || v.includes('crit')) return 'urgent';
  if (v === '2' || v.includes('high')) return 'high';
  if (v === '4' || v.includes('low')) return 'low';
  return 'medium';
}

export function parseTasksImport(rawText: string, filename = 'tasks.csv', defaultAssigneeId = ''): Array<Omit<PipelineTask, 'id'>> {
  const isJson = filename.toLowerCase().endsWith('.json') || rawText.trim().startsWith('[') || rawText.trim().startsWith('{');
  let records: Array<Record<string, any>> = [];
  if (isJson) {
    const parsed = JSON.parse(stripBom(rawText));
    records = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.issues)
        ? parsed.issues
        : Array.isArray(parsed?.pipelineTasks)
          ? parsed.pipelineTasks
          : Array.isArray(parsed?.tasks)
            ? parsed.tasks
            : [];
  } else {
    records = parseCsv(rawText);
  }
  return records
    .map((r): Omit<PipelineTask, 'id'> | null => {
      const title = pickField(r, ['title', 'name', 'summary', 'task']);
      if (!title) return null;
      return {
        title,
        description: pickField(r, ['description', 'details', 'notes', 'body']),
        stage: normalizeStage(pickField(r, ['stage', 'status', 'state', 'column'])),
        priority: normalizePriority(pickField(r, ['priority'])),
        assigneeId: pickField(r, ['assigneeid', 'assignee_id']) || defaultAssigneeId,
        dueDate: pickField(r, ['duedate', 'due_date', 'due']) || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        tags: splitList(r.tags || r.labels),
        linearIssueKey: pickField(r, ['linearissuekey', 'linear_key', 'identifier', 'key']) || undefined,
      };
    })
    .filter((t): t is Omit<PipelineTask, 'id'> => Boolean(t));
}

function normalizePlatform(raw: string): ArcReviewer['platform'] {
  const v = raw.toLowerCase();
  if (v.includes('bookstagram') || v.includes('insta')) return 'Bookstagram';
  if (v.includes('booktok') || v.includes('tiktok')) return 'BookTok';
  if (v.includes('edit')) return 'Editorial';
  if (v.includes('trade') || v.includes('kirkus') || v.includes('pw')) return 'Trade Press';
  if (v.includes('news') || v.includes('substack')) return 'Newsletter';
  return 'NetGalley';
}

function normalizeArcStatus(raw: string): ArcReviewer['status'] {
  const v = raw.toLowerCase();
  if (v.includes('review')) return 'reviewed';
  if (v.includes('read')) return 'reading';
  if (v.includes('sent')) return 'sent';
  if (v.includes('declin')) return 'declined';
  return 'invited';
}

export function parseArcImport(rawText: string, filename = 'arcs.csv'): Array<Omit<ArcReviewer, 'id'>> {
  const isJson = filename.toLowerCase().endsWith('.json') || rawText.trim().startsWith('[') || rawText.trim().startsWith('{');
  let records: Array<Record<string, any>> = [];
  if (isJson) {
    const parsed = JSON.parse(stripBom(rawText));
    records = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.arcReviewers) ? parsed.arcReviewers : [];
  } else {
    records = parseCsv(rawText);
  }
  return records
    .map((r): Omit<ArcReviewer, 'id'> | null => {
      const name = pickField(r, ['name', 'reviewer', 'full_name', 'handle']);
      if (!name) return null;
      const ratingRaw = Number(pickField(r, ['rating', 'stars']));
      return {
        name,
        platform: normalizePlatform(pickField(r, ['platform', 'channel', 'source'])),
        email: pickField(r, ['email', 'contact']) || 'arc@example.com',
        status: normalizeArcStatus(pickField(r, ['status', 'stage'])),
        rating: Number.isFinite(ratingRaw) && ratingRaw > 0 ? Math.min(5, Math.max(1, ratingRaw)) : undefined,
        pullQuote: pickField(r, ['pullquote', 'pull_quote', 'quote', 'review']) || undefined,
      };
    })
    .filter((a): a is Omit<ArcReviewer, 'id'> => Boolean(a));
}

export function parseBeatsImport(rawText: string, filename: string, framework: StoryFramework): Array<Omit<StoryBeat, 'id'>> {
  const isJson = filename.toLowerCase().endsWith('.json') || rawText.trim().startsWith('[') || rawText.trim().startsWith('{');
  let records: Array<Record<string, any>> = [];
  if (isJson) {
    const parsed = JSON.parse(stripBom(rawText));
    records = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.storyBeats) ? parsed.storyBeats : Array.isArray(parsed?.beats) ? parsed.beats : [];
  } else {
    records = parseCsv(rawText);
  }
  return records
    .map((r, idx): Omit<StoryBeat, 'id'> | null => {
      const label = pickField(r, ['label', 'title', 'beat', 'name']);
      if (!label) return null;
      const pctRaw = Number(pickField(r, ['targetpercent', 'target_percent', 'percent', 'pct']));
      const fallbackPct = Math.round(((idx + 1) / Math.max(1, records.length)) * 100);
      return {
        framework,
        order: idx + 1,
        act: pickField(r, ['act']) || (idx < records.length / 3 ? 'Act I' : idx < (records.length * 2) / 3 ? 'Act II' : 'Act III'),
        label,
        targetPercent: Number.isFinite(pctRaw) && pctRaw > 0 ? Math.min(100, pctRaw) : fallbackPct,
        description: pickField(r, ['description', 'summary', 'notes']),
        completed: String(r.completed ?? r.done ?? 'false').toLowerCase() === 'true',
      };
    })
    .filter((b): b is Omit<StoryBeat, 'id'> => Boolean(b));
}

export const CSV_TEMPLATES: Partial<Record<ImportKind, { filename: string; content: string }>> = {
  characters: {
    filename: 'folio-characters-template.csv',
    content:
      'name,role,tagline,age,occupation,origin,status,traits,flaws,virtues,bio,sample_line\n' +
      'Isolde Vance,protagonist,"Charts forgotten coastal shoals",29,Cartographer,Vaelora,alive,"observant;stubborn","secretive;impatient","loyal;brave","Raised aboard a survey brig.","The tide remembers what the senate burns."\n' +
      'Orin Kestrel,antagonist,"Keeper of the Admiralty cipher",46,Harbor Magistrate,Halcyon,alive,"calculating;charming","ruthless;proud","disciplined","Architect of the ink tariff.","Order costs less than grief."',
  },
  codex: {
    filename: 'folio-codex-template.csv',
    content:
      'name,category,summary,details,tags,era\n' +
      'Glass Meridian,artifact,"Submerged brass astrolabe","Aligns memory-tide currents every lunar solstice.","relic;navigation","Third Founding"\n' +
      'Lantern Ward,location,"Cliffside harbor quarter","Home to chartmakers, dive-bellwrights, and tide-readers.","harbor;city","Current"',
  },
  tasks: {
    filename: 'folio-tasks-template.csv',
    content:
      'title,description,stage,priority,dueDate,tags,linearIssueKey\n' +
      'Tighten Chapter 2 opening,"Cut 200 words of weather exposition.",line_edit,high,2027-01-18,"revision;pacing",OMN-201\n' +
      'Fact-check tide tables,"Verify spring tide interval vs Codex.",proofread,medium,2027-01-25,"continuity",OMN-202',
  },
  arcs: {
    filename: 'folio-arcs-template.csv',
    content:
      'name,platform,email,status,rating,pullQuote\n' +
      'Elena Cruz,Bookstagram,elena.reads@example.com,reviewed,5,"A luminous coastal mystery with razor-sharp pacing."\n' +
      'Devon Park,NetGalley,dpark@example.com,reading,,',
  },
  beats: {
    filename: 'folio-beats-template.csv',
    content:
      'act,label,targetPercent,description,completed\n' +
      'Act I,Harbor Bell Omen,10,"Protagonist discovers the sealed copper cylinder at slack tide.",true\n' +
      'Act II,Admiralty Gala,50,"Public confrontation exposes the forged sounding ledger.",false\n' +
      'Act III,Invert the Prism,90,"Climax during storm surge forces the irreversible choice.",false',
  },
};

export function downloadCsvTemplate(kind: ImportKind) {
  const tpl = CSV_TEMPLATES[kind];
  if (!tpl) return;
  const blob = new Blob([tpl.content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = tpl.filename;
  a.click();
  URL.revokeObjectURL(url);
}
