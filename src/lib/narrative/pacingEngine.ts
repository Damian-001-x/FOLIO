// Narrative Pacing Seismograph & Scene Surgery X-Ray (100% deterministic client-side)
import { BookProject, Chapter } from '../../types';

export type BeatTemplateId = 'thriller' | 'literary' | 'action';

export interface SceneXRay {
  id: string;
  chapterId: string;
  chapterNumber: number;
  chapterTitle: string;
  sceneTitle: string;
  wordCount: number;
  dialoguePct: number;
  actionPct: number;
  expositionPct: number;
  interiorityPct: number;
  tensionScore: number; // 0-100 computed
  targetTension: number; // from selected beat curve
  sensoryDensity: number; // hits per 100 words
  avgSentenceLength: number;
  sentenceVariance: number;
  readingGrade: number;
  deadZones: Array<{ excerpt: string; wordCount: number; reason: string }>;
  pacingVerdict: 'Brisk' | 'Balanced' | 'Atmospheric' | 'Dense';
}

export interface BookPacingReport {
  scenes: SceneXRay[];
  chapters: SceneXRay[];
  avgTension: number;
  avgDialoguePct: number;
  avgSensory: number;
  totalDeadZones: number;
  avgGrade: number;
}

export const BEAT_TEMPLATES: Record<BeatTemplateId, { label: string; desc: string; points: number[] }> = {
  thriller: {
    label: 'Literary Thriller (3-Act)',
    desc: 'Hook peak → escalating midpoint reversal → steep climax.',
    points: [58, 44, 62, 74, 52, 86, 94, 48],
  },
  literary: {
    label: 'Slow-Burn Literary',
    desc: 'Atmospheric wave rising gradually toward quiet devastation.',
    points: [36, 42, 48, 55, 62, 68, 76, 54],
  },
  action: {
    label: 'High-Octane Action',
    desc: 'Rapid alternating spikes with brief recovery breaths.',
    points: [74, 58, 82, 68, 90, 78, 96, 62],
  },
};

const SENSORY_WORDS = new Set([
  'amber', 'pale', 'dark', 'glow', 'shimmer', 'crimson', 'copper', 'brass', 'silver', 'shadow',
  'fog', 'mist', 'lantern', 'bright', 'flicker', 'gleam', 'glass', 'iron', 'gold', 'slate',
  'sound', 'knock', 'bell', 'whisper', 'scream', 'hum', 'tick', 'creak', 'splash', 'echo',
  'ring', 'sigh', 'chime', 'clatter', 'roar', 'silence', 'hush', 'voice', 'softly', 'sharp',
  'salt', 'smoke', 'oil', 'tea', 'rain', 'pine', 'cedar', 'hemp', 'rust', 'bitter',
  'cold', 'chill', 'warm', 'heat', 'wet', 'damp', 'rough', 'smooth', 'tremble', 'grip',
  'weight', 'heavy', 'burn', 'sting', 'ache', 'breath', 'pulse', 'stone', 'velvet', 'sharp',
]);

const INTERIORITY_WORDS = new Set([
  'thought', 'wondered', 'knew', 'remembered', 'felt', 'feared', 'believed', 'imagined',
  'doubted', 'realized', 'understood', 'recalled', 'hoped', 'wished', 'regretted', 'suspected',
  'memory', 'inside', 'ribs', 'chest', 'heart', 'mind', 'instinct', 'quietly', 'seemed',
]);

const ACTION_VERBS = new Set([
  'stepped', 'ran', 'grabbed', 'pushed', 'pulled', 'slammed', 'turned', 'reached', 'knelt',
  'crossed', 'dropped', 'caught', 'struck', 'opened', 'closed', 'followed', 'climbed', 'hurried',
  'pressed', 'tightened', 'coiled', 'blotted', 'slid', 'jerked', 'sprang', 'dashed', 'cut', 'lifted',
  'shoved', 'locked', 'unlocked', 'hid', 'bolted', 'hurled', 'drew', 'froze',
]);

const TENSION_WORDS = new Set([
  'blood', 'warning', 'danger', 'urgent', 'scream', 'blade', 'knife', 'gun', 'dead', 'murder',
  'secret', 'betray', 'fear', 'panic', 'sudden', 'shatter', 'trap', 'vanish', 'missing', 'lock',
  'stolen', 'fog', 'threat', 'refused', 'never', 'wrong', 'coldness', 'knock', 'shadow', 'ghost',
  'crash', 'fire', 'poison', 'chase', 'hunt', 'burn', 'broken', 'lies', 'truth', 'reveal',
]);

function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const matches = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, matches ? matches.length : 1);
}

function interpolateCurve(points: number[], progress: number): number {
  if (points.length === 0) return 50;
  if (points.length === 1) return points[0];
  const scaled = Math.max(0, Math.min(1, progress)) * (points.length - 1);
  const lo = Math.floor(scaled);
  const hi = Math.min(points.length - 1, lo + 1);
  const t = scaled - lo;
  return Math.round(points[lo] * (1 - t) + points[hi] * t);
}

export function analyzeProseUnit(
  id: string,
  chapterId: string,
  chapterNumber: number,
  chapterTitle: string,
  sceneTitle: string,
  text: string,
  baseTensionOutOf10: number,
  targetTension: number,
): SceneXRay {
  const trimmed = (text || '').trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  if (wordCount === 0) {
    return {
      id, chapterId, chapterNumber, chapterTitle, sceneTitle,
      wordCount: 0, dialoguePct: 0, actionPct: 0, expositionPct: 100, interiorityPct: 0,
      tensionScore: Math.round(baseTensionOutOf10 * 10),
      targetTension,
      sensoryDensity: 0, avgSentenceLength: 0, sentenceVariance: 0, readingGrade: 0,
      deadZones: [], pacingVerdict: 'Dense',
    };
  }

  // Extract quoted dialogue characters vs total characters
  const quotes = trimmed.match(/[“"][^”"]+[”"]/g) || [];
  const dialogueWords = quotes.join(' ').trim().split(/\s+/).filter(Boolean).length;
  const dialoguePct = Math.min(85, Math.round((dialogueWords / wordCount) * 100));

  let sensoryHits = 0;
  let interiorHits = 0;
  let actionHits = 0;
  let tensionHits = 0;
  let syllables = 0;

  for (const w of words) {
    const clean = w.toLowerCase().replace(/[^a-z'-]/g, '');
    if (SENSORY_WORDS.has(clean)) sensoryHits++;
    if (INTERIORITY_WORDS.has(clean)) interiorHits++;
    if (ACTION_VERBS.has(clean)) actionHits++;
    if (TENSION_WORDS.has(clean)) tensionHits++;
    syllables += countSyllables(clean);
  }

  const remaining = Math.max(0, 100 - dialoguePct);
  const rawAction = Math.max(0.5, actionHits * 2.4);
  const rawInt = Math.max(0.5, interiorHits * 2.2);
  const rawExpo = Math.max(1.2, (wordCount / 18) - rawAction * 0.45 - rawInt * 0.35);
  const sum = rawAction + rawInt + rawExpo;
  const actionPct = Math.round((rawAction / sum) * remaining);
  const interiorityPct = Math.round((rawInt / sum) * remaining);
  const expositionPct = Math.max(0, remaining - actionPct - interiorityPct);

  const sentences = trimmed.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 1);
  const sentLens = sentences.map((s) => s.split(/\s+/).filter(Boolean).length);
  const avgSentenceLength = sentLens.length
    ? Number((sentLens.reduce((a, b) => a + b, 0) / sentLens.length).toFixed(1))
    : 0;
  const mean = avgSentenceLength;
  const variance = sentLens.length > 1
    ? Math.sqrt(sentLens.reduce((a, b) => a + (b - mean) ** 2, 0) / sentLens.length)
    : 0;
  const sentenceVariance = Number(variance.toFixed(1));

  const fkGrade = sentences.length
    ? 0.39 * (wordCount / sentences.length) + 11.8 * (syllables / wordCount) - 15.59
    : 0;
  const readingGrade = Number(Math.max(1, Math.min(18, fkGrade)).toFixed(1));

  const sensoryDensity = Number(((sensoryHits / wordCount) * 100).toFixed(1));
  const questionMarks = (trimmed.match(/\?/g) || []).length;
  const exclamations = (trimmed.match(/!/g) || []).length;
  const emDashes = (trimmed.match(/—|--/g) || []).length;

  const computedTension = Math.min(
    99,
    Math.max(
      12,
      Math.round(
        baseTensionOutOf10 * 5.2 +
        (tensionHits / Math.max(1, wordCount)) * 420 +
        (actionHits / Math.max(1, wordCount)) * 220 +
        Math.min(14, (questionMarks + exclamations) * 2.5) +
        Math.min(8, emDashes * 1.1) -
        Math.max(0, avgSentenceLength - 22) * 0.9,
      ),
    ),
  );

  // Detect dead zones: long non-dialogue paragraphs (> 105 words without quote, question, or punchy turn)
  const paragraphs = trimmed.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const deadZones: SceneXRay['deadZones'] = [];
  for (const para of paragraphs) {
    const pw = para.split(/\s+/).filter(Boolean).length;
    const hasQuote = /[“"][^”"]+[”"]/.test(para);
    const hasTurn = /\?|!|\b(but|however|suddenly|yet|until|except)\b/i.test(para);
    if (pw >= 95 && !hasQuote && !hasTurn) {
      deadZones.push({
        excerpt: para.slice(0, 120) + (para.length > 120 ? '…' : ''),
        wordCount: pw,
        reason: 'Long exposition block with no dialogue or dramatic pivot.',
      });
    } else if (pw >= 145 && !hasQuote) {
      deadZones.push({
        excerpt: para.slice(0, 120) + (para.length > 120 ? '…' : ''),
        wordCount: pw,
        reason: 'Dense uninterrupted narration (>145 words without spoken beat).',
      });
    }
  }

  let pacingVerdict: SceneXRay['pacingVerdict'] = 'Balanced';
  if (dialoguePct >= 38 || (avgSentenceLength <= 13 && actionPct >= 26)) pacingVerdict = 'Brisk';
  else if (deadZones.length > 0 || (expositionPct >= 58 && avgSentenceLength >= 20)) pacingVerdict = 'Dense';
  else if (sensoryDensity >= 4.5 && dialoguePct < 24) pacingVerdict = 'Atmospheric';

  return {
    id, chapterId, chapterNumber, chapterTitle, sceneTitle,
    wordCount, dialoguePct, actionPct, expositionPct, interiorityPct,
    tensionScore: computedTension, targetTension, sensoryDensity,
    avgSentenceLength, sentenceVariance, readingGrade, deadZones, pacingVerdict,
  };
}

export function analyzeBookPacing(book: BookProject, templateId: BeatTemplateId = 'thriller'): BookPacingReport {
  const curve = BEAT_TEMPLATES[templateId].points;
  const chapters: SceneXRay[] = [];
  const scenes: SceneXRay[] = [];

  const totalChapters = Math.max(1, book.chapters.length);
  book.chapters.forEach((ch: Chapter, idx: number) => {
    const progress = totalChapters === 1 ? 0.5 : idx / (totalChapters - 1);
    const targetT = interpolateCurve(curve, progress);
    const chFullText = ch.scenes && ch.scenes.length > 0
      ? ch.scenes.map((s) => s.content).join('\n\n')
      : ch.content;
    chapters.push(
      analyzeProseUnit(ch.id, ch.id, ch.number, ch.title, `Chapter ${ch.number}`, chFullText, ch.tensionScore || 5, targetT),
    );
    const chScenes = ch.scenes && ch.scenes.length > 0 ? ch.scenes : [{
      id: `${ch.id}-main`,
      title: ch.subtitle || ch.title,
      content: ch.content,
      tensionScore: ch.tensionScore || 5,
    }];
    chScenes.forEach((sc, sIdx) => {
      const sp = totalChapters === 1
        ? sIdx / Math.max(1, chScenes.length - 1)
        : (idx + sIdx / Math.max(1, chScenes.length)) / totalChapters;
      scenes.push(
        analyzeProseUnit(
          sc.id, ch.id, ch.number, ch.title, sc.title, sc.content, sc.tensionScore || ch.tensionScore || 5,
          interpolateCurve(curve, sp),
        ),
      );
    });
  });

  const nonEmpty = chapters.filter((c) => c.wordCount > 0);
  const denom = Math.max(1, nonEmpty.length);
  return {
    scenes,
    chapters,
    avgTension: Math.round(nonEmpty.reduce((a, b) => a + b.tensionScore, 0) / denom),
    avgDialoguePct: Math.round(nonEmpty.reduce((a, b) => a + b.dialoguePct, 0) / denom),
    avgSensory: Number((nonEmpty.reduce((a, b) => a + b.sensoryDensity, 0) / denom).toFixed(1)),
    totalDeadZones: scenes.reduce((a, b) => a + b.deadZones.length, 0),
    avgGrade: Number((nonEmpty.reduce((a, b) => a + b.readingGrade, 0) / denom).toFixed(1)),
  };
}
