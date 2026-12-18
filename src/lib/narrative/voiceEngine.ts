// Character Voice DNA & "Blind Dialogue" Auditor (deterministic + optional AI re-voice)
import { BookProject, Character } from '../../types';
import { getCharacterMatchTokens } from './characterMatch';

export interface DialogueLine {
  id: string;
  chapterId: string;
  chapterNumber: number;
  chapterTitle: string;
  quote: string; // without outer quotes
  contextBefore: string;
  contextAfter: string;
  speakerId: string; // character id or 'unassigned'
  speakerName: string;
  maskedExcerpt: string; // speaker name stripped for Blind Test
}

export interface CharacterVoiceProfile {
  characterId: string;
  name: string;
  role: string;
  lineCount: number;
  totalWords: number;
  avgQuoteWords: number;
  wordVariance: number;
  lexicalDiversity: number; // 0-100 TTR
  contractionRate: number; // % of lines using contractions
  questionRate: number; // % of lines asking questions
  exclamationRate: number; // % of lines with !
  hedgingRate: number; // % using maybe/perhaps/seem/might
  formalityScore: number; // 0 (colloquial) - 100 (formal)
  signatureWords: string[];
  sampleLines: DialogueLine[];
  color: string;
}

export interface VoiceSimilarityPair {
  aId: string;
  aName: string;
  bId: string;
  bName: string;
  similarity: number; // 0-100
  flagged: boolean;
}

export interface VoiceAuditReport {
  lines: DialogueLine[];
  profiles: CharacterVoiceProfile[];
  similarities: VoiceSimilarityPair[];
  blindPool: DialogueLine[];
  unassignedCount: number;
}

const STOP_WORDS = new Set([
  'the', 'and', 'that', 'have', 'for', 'not', 'with', 'you', 'this', 'but', 'his', 'from',
  'they', 'she', 'her', 'will', 'one', 'all', 'would', 'there', 'their', 'what', 'out',
  'about', 'who', 'get', 'which', 'when', 'make', 'can', 'like', 'just', 'him', 'know',
  'take', 'into', 'your', 'some', 'could', 'them', 'see', 'other', 'than', 'then', 'now',
  'only', 'its', 'also', 'back', 'after', 'use', 'two', 'how', 'our', 'way', 'even', 'new',
  'want', 'any', 'these', 'give', 'most', 'was', 'were', 'are', 'had', 'has', 'been', 'did',
  'does', 'said', 'asked', 'told', 'here', 'don', 'didn', 'won', 'isn', 'can', 'are', 'very',
]);

const HEDGE_RE = /\b(maybe|perhaps|might|possibly|seems?|sort of|kind of|suppose|probably|guess|almost)\b/i;
const CONTRACTION_RE = /\b[a-z]+(?:['’](?:t|s|re|ve|ll|d|m))\b/i;
const COLLOQUIAL_RE = /\b(ain't|gonna|wanna|yeah|nope|yep|folks|damn|hell|kid|old|eh)\b/i;
const ROLE_COLORS = ['#9a342d', '#2e6a4f', '#3b6d9c', '#a87528', '#6c4f9b', '#2b7a78', '#b4692c'];

function characterTokens(c: Character): string[] {
  return getCharacterMatchTokens(c);
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findSpeaker(
  before: string,
  after: string,
  characters: Character[],
  lastSpeakerId: string,
): Character | null {
  const scores = new Map<string, number>();

  for (const c of characters) {
    const tokens = characterTokens(c);
    let score = 0;
    for (const tok of tokens) {
      const re = new RegExp(`\\b${escapeRe(tok)}\\b`, 'i');
      // Strong weight immediately after quote ("...", said Tam / Seren asked)
      if (re.test(after.slice(0, 72))) score += tok === c.name ? 9 : 6;
      // Strong weight immediately before quote (Seren stepped closer: "...")
      if (re.test(before.slice(-85))) score += tok === c.name ? 8 : 5;
      // Mild broader context
      if (re.test(after)) score += 1.5;
      if (re.test(before)) score += 1;
    }
    if (score > 0) scores.set(c.id, score);
  }

  let best: Character | null = null;
  let bestScore = 0;
  for (const c of characters) {
    const sc = scores.get(c.id) || 0;
    if (sc > bestScore) {
      bestScore = sc;
      best = c;
    }
  }
  if (best) return best;

  // Alternate pronoun carryover only if no one matched and we have a recent speaker
  if (lastSpeakerId && lastSpeakerId !== 'unassigned') {
    const prev = characters.find((c) => c.id === lastSpeakerId);
    if (prev && /\b(he|she|they)\s+(said|whispered|murmured|asked|replied|added|called)\b/i.test(after.slice(0, 55))) {
      return prev;
    }
  }
  return null;
}

function stripSpeakerNames(text: string, characters: Character[]): string {
  let out = text;
  const allTokens = characters
    .flatMap((c) => characterTokens(c))
    .sort((a, b) => b.length - a.length);
  for (const tok of allTokens) {
    out = out.replace(new RegExp(`\\b${escapeRe(tok)}\\b`, 'gi'), '••••');
  }
  return out;
}

export function auditBookVoices(book: BookProject): VoiceAuditReport {
  const lines: DialogueLine[] = [];
  const characters = book.characters;

  for (const ch of book.chapters) {
    const prose = ch.scenes && ch.scenes.length > 0
      ? ch.scenes.map((s) => s.content).join('\n\n')
      : ch.content;
    const re = /[“"]([^”"]{4,360})[”"]/g;
    let m: RegExpExecArray | null;
    let lastSpeakerId = 'unassigned';
    let idx = 0;

    while ((m = re.exec(prose)) !== null) {
      const quote = m[1].trim();
      const start = m.index;
      const end = m.index + m[0].length;
      const before = prose.slice(Math.max(0, start - 130), start);
      const after = prose.slice(end, Math.min(prose.length, end + 130));
      const matched = findSpeaker(before, after, characters, lastSpeakerId);
      const speakerId = matched ? matched.id : 'unassigned';
      const speakerName = matched ? matched.name : 'Unassigned';
      if (matched) lastSpeakerId = matched.id;

      // Masked blind snippet: quote alone + neutralised action beat
      const cleanQuote = stripSpeakerNames(quote, characters);
      lines.push({
        id: `${ch.id}-dl-${idx++}`,
        chapterId: ch.id,
        chapterNumber: ch.number,
        chapterTitle: ch.title,
        quote,
        contextBefore: before.trim(),
        contextAfter: after.trim(),
        speakerId,
        speakerName,
        maskedExcerpt: `“${cleanQuote}”`,
      });
    }
  }

  const profiles: CharacterVoiceProfile[] = characters.map((c, idx) => {
    const cLines = lines.filter((l) => l.speakerId === c.id);
    const wordsList = cLines.map((l) => l.quote.split(/\s+/).filter(Boolean));
    const lens = wordsList.map((w) => w.length);
    const totalWords = lens.reduce((a, b) => a + b, 0);
    const avgQuoteWords = lens.length ? Number((totalWords / lens.length).toFixed(1)) : 0;
    const wordVariance = lens.length > 1
      ? Number(Math.sqrt(lens.reduce((a, b) => a + (b - avgQuoteWords) ** 2, 0) / lens.length).toFixed(1))
      : 0;

    const flatClean = wordsList.flat().map((w) => w.toLowerCase().replace(/[^a-z']/g, '')).filter(Boolean);
    const unique = new Set(flatClean);
    const lexicalDiversity = flatClean.length ? Math.round((unique.size / flatClean.length) * 100) : 0;

    const freq = new Map<string, number>();
    for (const w of flatClean) {
      const bare = w.replace(/'/g, '');
      if (bare.length < 4 || STOP_WORDS.has(bare)) continue;
      freq.set(bare, (freq.get(bare) || 0) + 1);
    }
    const signatureWords = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([w]) => w);

    const denom = Math.max(1, cLines.length);
    const contractionRate = cLines.length ? Math.round((cLines.filter((l) => CONTRACTION_RE.test(l.quote)).length / denom) * 100) : 0;
    const questionRate = cLines.length ? Math.round((cLines.filter((l) => l.quote.includes('?')).length / denom) * 100) : 0;
    const exclamationRate = cLines.length ? Math.round((cLines.filter((l) => l.quote.includes('!')).length / denom) * 100) : 0;
    const hedgingRate = cLines.length ? Math.round((cLines.filter((l) => HEDGE_RE.test(l.quote)).length / denom) * 100) : 0;
    const colloquialHits = cLines.filter((l) => COLLOQUIAL_RE.test(l.quote)).length;
    const formalityScore = cLines.length
      ? Math.max(10, Math.min(98, Math.round(68 - contractionRate * 0.35 - (colloquialHits / denom) * 24 + Math.min(18, avgQuoteWords * 1.1))))
      : 50;

    return {
      characterId: c.id,
      name: c.name,
      role: c.role,
      lineCount: cLines.length,
      totalWords,
      avgQuoteWords,
      wordVariance,
      lexicalDiversity,
      contractionRate,
      questionRate,
      exclamationRate,
      hedgingRate,
      formalityScore,
      signatureWords,
      sampleLines: cLines.slice(0, 4),
      color: ROLE_COLORS[idx % ROLE_COLORS.length],
    };
  });

  // Pairwise cosine similarity between characters that have spoken lines
  const active = profiles.filter((p) => p.lineCount > 0);
  const similarities: VoiceSimilarityPair[] = [];
  const vec = (p: CharacterVoiceProfile) => [
    p.avgQuoteWords / 25,
    p.wordVariance / 15,
    p.lexicalDiversity / 100,
    p.contractionRate / 100,
    p.questionRate / 100,
    p.hedgingRate / 100,
    p.formalityScore / 100,
  ];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = vec(active[i]);
      const b = vec(active[j]);
      let dot = 0, ma = 0, mb = 0;
      for (let k = 0; k < a.length; k++) {
        dot += a[k] * b[k];
        ma += a[k] * a[k];
        mb += b[k] * b[k];
      }
      const sim = ma && mb ? Math.round((dot / (Math.sqrt(ma) * Math.sqrt(mb))) * 100) : 0;
      similarities.push({
        aId: active[i].characterId,
        aName: active[i].name,
        bId: active[j].characterId,
        bName: active[j].name,
        similarity: sim,
        flagged: sim >= 92,
      });
    }
  }
  similarities.sort((x, y) => y.similarity - x.similarity);

  // Blind dialogue pool: attributed lines sorted deterministically by length/char id mix
  const blindPool = lines
    .filter((l) => l.speakerId !== 'unassigned' && l.quote.split(/\s+/).length >= 4)
    .slice(0, 12);

  return {
    lines,
    profiles,
    similarities,
    blindPool,
    unassignedCount: lines.filter((l) => l.speakerId === 'unassigned').length,
  };
}
