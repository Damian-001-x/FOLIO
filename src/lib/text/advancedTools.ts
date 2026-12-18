import { BookProject, Chapter } from '../../types';
import { countWords } from '../../data/seedData';
import { analyzeReadability } from '../nlp/proofreadEngine';

export interface SearchHit {
  chapterId: string;
  chapterNumber: number;
  chapterTitle: string;
  sceneId?: string;
  sceneTitle: string;
  index: number;
  matchText: string;
  before: string;
  after: string;
}

export interface SearchOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
  regex: boolean;
}

export function buildSearchRegex(query: string, opts: SearchOptions): RegExp | null {
  if (!query) return null;
  try {
    let source = opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (opts.wholeWord) source = `\\b(?:${source})\\b`;
    return new RegExp(source, opts.caseSensitive ? 'g' : 'gi');
  } catch {
    return null;
  }
}

export function searchManuscript(book: BookProject, query: string, opts: SearchOptions): { hits: SearchHit[]; regexError: boolean } {
  if (!query.trim()) return { hits: [], regexError: false };
  const rx = buildSearchRegex(query, opts);
  if (!rx) return { hits: [], regexError: true };

  const hits: SearchHit[] = [];
  for (const ch of book.chapters) {
    const scenes = ch.scenes && ch.scenes.length > 0 ? ch.scenes : [{ id: undefined as string | undefined, title: ch.title, content: ch.content }];
    for (const sc of scenes) {
      const text = sc.content || '';
      rx.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rx.exec(text)) !== null) {
        if (m[0].length === 0) {
          rx.lastIndex++;
          continue;
        }
        const start = Math.max(0, m.index - 38);
        const end = Math.min(text.length, m.index + m[0].length + 46);
        hits.push({
          chapterId: ch.id,
          chapterNumber: ch.number,
          chapterTitle: ch.title,
          sceneId: sc.id,
          sceneTitle: sc.title,
          index: m.index,
          matchText: m[0],
          before: (start > 0 ? '…' : '') + text.slice(start, m.index).replace(/\n/g, ' '),
          after: text.slice(m.index + m[0].length, end).replace(/\n/g, ' ') + (end < text.length ? '…' : ''),
        });
        if (hits.length >= 250) return { hits, regexError: false };
      }
    }
  }
  return { hits, regexError: false };
}

export interface ChapterAnalyticsPoint {
  chapterId: string;
  label: string;
  title: string;
  words: number;
  dialoguePct: number;
  tension: number;
  avgSentence: number;
  readMin: number;
}

export interface CharacterVoiceProfile {
  characterId: string;
  name: string;
  role: string;
  color: string;
  lines: number;
  words: number;
  avgWordsPerLine: number;
  questionPct: number;
  exclaimPct: number;
  signatureWords: string[];
}

export interface EchoWord {
  word: string;
  count: number;
}

const STOPWORDS = new Set([
  'the','and','that','with','from','this','were','they','have','into','their','there','what','when','your','about','would','could','should','which','while','where','been','some','them','then','than','only','just','like','more','very','over','down','back','even','after','before','through','still','again','under','never','always','every','those','these','upon','without','around','between','against','first','other','said','asked','replied','know','made','came','went','looked','turned','stood','eyes','hand','hands','voice','head','door','room','face','time','away','once','here','also','both','each','much','many','most','such','well','must','will','shall','did','does','was','are','for','not','but','you','she','her','him','his','had','out','all','one','two','now','who','how','why','its','our','too','off','way','day','man','men','old','new','own','see','saw','got','let','may','might','yet',
]);

export function computeManuscriptAnalytics(book: BookProject): {
  chapters: ChapterAnalyticsPoint[];
  voices: CharacterVoiceProfile[];
  echoWords: EchoWord[];
  weakOpeners: EchoWord[];
} {
  const chapters: ChapterAnalyticsPoint[] = book.chapters.map((ch: Chapter) => {
    const r = analyzeReadability(ch.content || '');
    const tensions = (ch.scenes || []).map((s) => s.tensionScore || 5);
    const avgTension = tensions.length ? tensions.reduce((a, b) => a + b, 0) / tensions.length : 5;
    return {
      chapterId: ch.id,
      label: `Ch ${ch.number}`,
      title: ch.title,
      words: countWords(ch.content || ''),
      dialoguePct: r.dialogueRatioPercent,
      tension: Number(avgTension.toFixed(1)),
      avgSentence: r.avgSentenceLength,
      readMin: r.readingTimeMinutes,
    };
  });

  const fullText = book.chapters.map((c) => c.content || '').join('\n\n');

  // Character dialogue attribution (checks nearby text around quoted lines)
  const voices: CharacterVoiceProfile[] = book.characters.map((char, idx) => {
    const first = char.name.split(/\s+/)[0];
    const color = char.palette?.[0] || ['#9a342d', '#b88b3f', '#4e6f5b', '#4d658d', '#7c5c8a'][idx % 5];
    const quoteRx = /["“]([^"”]{2,420})["”]/g;
    let m: RegExpExecArray | null;
    const matchedLines: string[] = [];
    const wordFreq = new Map<string, number>();

    while ((m = quoteRx.exec(fullText)) !== null) {
      const quote = m[1].trim();
      const windowBefore = fullText.slice(Math.max(0, m.index - 70), m.index);
      const windowAfter = fullText.slice(m.index + m[0].length, Math.min(fullText.length, m.index + m[0].length + 70));
      const rxName = new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (rxName.test(windowAfter) || rxName.test(windowBefore)) {
        matchedLines.push(quote);
        const tokens = quote.toLowerCase().match(/[a-z']{4,}/g) || [];
        for (const t of tokens) {
          if (!STOPWORDS.has(t) && t !== first.toLowerCase()) {
            wordFreq.set(t, (wordFreq.get(t) || 0) + 1);
          }
        }
      }
    }

    const totalWords = matchedLines.reduce((acc, ln) => acc + countWords(ln), 0);
    const questions = matchedLines.filter((ln) => ln.includes('?')).length;
    const exclaims = matchedLines.filter((ln) => ln.includes('!')).length;
    const sig = [...wordFreq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w);

    return {
      characterId: char.id,
      name: char.name,
      role: char.role,
      color,
      lines: matchedLines.length,
      words: totalWords,
      avgWordsPerLine: matchedLines.length ? Math.round(totalWords / matchedLines.length) : 0,
      questionPct: matchedLines.length ? Math.round((questions / matchedLines.length) * 100) : 0,
      exclaimPct: matchedLines.length ? Math.round((exclaims / matchedLines.length) * 100) : 0,
      signatureWords: sig,
    };
  }).sort((a, b) => b.lines - a.lines);

  // Echo words (5+ chars, non-stopword, repeated most)
  const echoMap = new Map<string, number>();
  const allTokens = fullText.toLowerCase().match(/[a-z]{5,}/g) || [];
  for (const w of allTokens) {
    if (!STOPWORDS.has(w)) echoMap.set(w, (echoMap.get(w) || 0) + 1);
  }
  const echoWords = [...echoMap.entries()]
    .filter(([, c]) => c >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([word, count]) => ({ word, count }));

  // Sentence openers
  const openerMap = new Map<string, number>();
  const sentences = splitIntoSentences(fullText);
  for (const s of sentences) {
    const firstWord = (s.match(/^[A-Za-z]+/)?.[0] || '').toLowerCase();
    if (firstWord.length >= 2) openerMap.set(firstWord, (openerMap.get(firstWord) || 0) + 1);
  }
  const weakOpeners = [...openerMap.entries()]
    .filter(([, c]) => c >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word, count]) => ({ word, count }));

  return { chapters, voices, echoWords, weakOpeners };
}

export function splitIntoSentences(text: string): string[] {
  if (!text.trim()) return [];
  const raw = text
    .replace(/\r\n/g, '\n')
    .split(/(?<=[.!?…]["”’)]?)\s+|\n{2,}/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 1);
  return raw;
}
