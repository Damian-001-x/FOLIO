import { Chapter, CodexEntry, ProofreadIssue } from '../../types';

export interface ReadabilityStats {
  words: number;
  sentences: number;
  paragraphs: number;
  characters: number;
  syllables: number;
  avgSentenceLength: number;
  avgWordLength: number;
  readingTimeMinutes: number;
  fleschReadingEase: number;
  fleschKincaidGrade: number;
  gunningFog: number;
  smogGrade: number;
  dialogueRatioPercent: number;
  adverbPercent: number;
  passiveCount: number;
  sentenceLengthBuckets: Array<{ label: string; count: number }>;
  topWords: Array<{ word: string; count: number }>;
  uniqueWordRatio: number;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'was', 'were', 'are', 'but',
  'not', 'had', 'his', 'her', 'she', 'him', 'they', 'them', 'their', 'into', 'over', 'out',
  'when', 'what', 'which', 'who', 'been', 'will', 'would', 'could', 'should', 'about', 'after',
  'before', 'there', 'here', 'only', 'just', 'like', 'some', 'more', 'very', 'also', 'than',
  'then', 'your', 'our', 'its', 'one', 'two', 'said', 'asked', 'down', 'back', 'through',
]);

const FILTER_WORDS = [
  'felt', 'saw', 'heard', 'watched', 'noticed', 'realized', 'decided', 'seemed', 'appeared',
  'wondered', 'thought', 'knew', 'actually', 'literally', 'basically', 'suddenly',
];

const ADVERB_ALLOWLIST = new Set([
  'only', 'early', 'family', 'lonely', 'daily', 'holy', 'ugly', 'lovely', 'friendly', 'belly',
  'supply', 'reply', 'rely', 'apply', 'fly', 'sly', 'july', 'ally', 'assembly', 'italy',
  'emily', 'elderly', 'costly', 'likely', 'unlikely', 'silly', 'chilly', 'jelly', 'rally',
]);

const US_UK_PAIRS: Array<{ us: string; uk: string }> = [
  { us: 'color', uk: 'colour' },
  { us: 'harbor', uk: 'harbour' },
  { us: 'honor', uk: 'honour' },
  { us: 'favor', uk: 'favour' },
  { us: 'armor', uk: 'armour' },
  { us: 'flavor', uk: 'flavour' },
  { us: 'neighbor', uk: 'neighbour' },
  { us: 'labor', uk: 'labour' },
  { us: 'center', uk: 'centre' },
  { us: 'theater', uk: 'theatre' },
  { us: 'fiber', uk: 'fibre' },
  { us: 'realize', uk: 'realise' },
  { us: 'recognize', uk: 'recognise' },
  { us: 'analyze', uk: 'analyse' },
  { us: 'gray', uk: 'grey' },
  { us: 'defense', uk: 'defence' },
  { us: 'license', uk: 'licence' },
  { us: 'catalog', uk: 'catalogue' },
  { us: 'traveling', uk: 'travelling' },
];

const CLICHES = [
  'at the end of the day',
  'cold sweat',
  'dead silence',
  'breath caught in her throat',
  'let out a breath she didn',
  'shivers down her spine',
  'piercing blue eyes',
  'time stood still',
  'heart skipped a beat',
  'eyes widened',
  'clenched his jaw',
  'crimson tide',
];

function estimateSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\b(Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof|Capt)\./gi, '$1<DOT>')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/<DOT>/g, '.').trim())
    .filter((s) => /[a-zA-Z0-9]/.test(s));
}

function getContext(text: string, index: number, matchLen: number): string {
  const start = Math.max(0, index - 42);
  const end = Math.min(text.length, index + matchLen + 42);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).replace(/\n+/g, ' ')}${suffix}`;
}

export function analyzeReadability(text: string): ReadabilityStats {
  const wordsArr = text.match(/\b[a-zA-Z''-]+\b/g) || [];
  const words = wordsArr.length;
  const sentencesArr = splitSentences(text);
  const sentences = Math.max(1, sentencesArr.length);
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length || 1;
  const characters = text.length;

  let syllables = 0;
  let complexWords = 0;
  const freqMap: Record<string, number> = {};
  let adverbCount = 0;

  for (const raw of wordsArr) {
    const w = raw.toLowerCase().replace(/^['-]+|['-]+$/g, '');
    if (!w) continue;
    const syl = estimateSyllables(w);
    syllables += syl;
    if (syl >= 3) complexWords++;
    if (w.endsWith('ly') && w.length > 4 && !ADVERB_ALLOWLIST.has(w)) {
      adverbCount++;
    }
    if (w.length > 3 && !STOP_WORDS.has(w)) {
      freqMap[w] = (freqMap[w] || 0) + 1;
    }
  }

  const avgSentenceLength = words / sentences;
  const avgWordLength = words > 0 ? wordsArr.reduce((acc, w) => acc + w.length, 0) / words : 0;
  const readingTimeMinutes = Math.max(1, Math.round(words / 238));

  const fleschReadingEase =
    words > 0 ? Math.max(0, Math.min(100, Math.round((206.835 - 1.015 * avgSentenceLength - 84.6 * (syllables / words)) * 10) / 10)) : 0;
  const fleschKincaidGrade =
    words > 0 ? Math.max(0, Math.round((0.39 * avgSentenceLength + 11.8 * (syllables / words) - 15.59) * 10) / 10) : 0;
  const gunningFog =
    words > 0 ? Math.max(0, Math.round((0.4 * (avgSentenceLength + 100 * (complexWords / words))) * 10) / 10) : 0;
  const smogGrade =
    words > 0 ? Math.max(0, Math.round((1.043 * Math.sqrt(complexWords * (30 / sentences)) + 3.1291) * 10) / 10) : 0;

  // Dialogue ratio: characters inside quotes vs total non-whitespace chars
  const dialogueMatches = text.match(/["“][^"”]*["”]/g) || [];
  const dialogueWords = dialogueMatches.reduce((acc, q) => acc + (q.match(/\b\w+\b/g)?.length || 0), 0);
  const dialogueRatioPercent = words > 0 ? Math.round((dialogueWords / words) * 100) : 0;

  const passiveMatches = text.match(/\b(was|were|is|are|been|being|be)\s+(\w+ed|broken|chosen|drawn|driven|forgotten|frozen|given|hidden|known|lost|made|written|struck|stolen|kept|built|left|read|sold|sent|torn|worn|found|seen|heard|said|told|held|cut)\b/gi) || [];

  const buckets = [
    { label: '1–8', count: 0 },
    { label: '9–16', count: 0 },
    { label: '17–24', count: 0 },
    { label: '25–32', count: 0 },
    { label: '33+', count: 0 },
  ];
  for (const s of sentencesArr) {
    const len = (s.match(/\b\w+\b/g) || []).length;
    if (len <= 8) buckets[0].count++;
    else if (len <= 16) buckets[1].count++;
    else if (len <= 24) buckets[2].count++;
    else if (len <= 32) buckets[3].count++;
    else buckets[4].count++;
  }

  const topWords = Object.entries(freqMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([word, count]) => ({ word, count }));

  const uniqueWordRatio = words > 0 ? Math.round((Object.keys(freqMap).length / Math.max(1, wordsArr.filter((w) => !STOP_WORDS.has(w.toLowerCase())).length)) * 100) : 0;

  return {
    words,
    sentences: sentencesArr.length,
    paragraphs,
    characters,
    syllables,
    avgSentenceLength: Math.round(avgSentenceLength * 10) / 10,
    avgWordLength: Math.round(avgWordLength * 10) / 10,
    readingTimeMinutes,
    fleschReadingEase,
    fleschKincaidGrade,
    gunningFog,
    smogGrade,
    dialogueRatioPercent,
    adverbPercent: words > 0 ? Math.round((adverbCount / words) * 1000) / 10 : 0,
    passiveCount: passiveMatches.length,
    sentenceLengthBuckets: buckets,
    topWords,
    uniqueWordRatio,
  };
}

export function runProofreadAudit(
  chapters: Chapter[],
  codex: CodexEntry[],
  houseStyle: 'US' | 'UK' = 'US',
  ignoredIds: string[] = []
): ProofreadIssue[] {
  const issues: ProofreadIssue[] = [];
  const ignoredSet = new Set(ignoredIds);
  const safeTerms = new Set(codex.filter((c) => c.spellcheckSafe).map((c) => c.name.toLowerCase()));

  for (const ch of chapters) {
    const text = ch.content || '';
    if (!text.trim()) continue;

    const pushIssue = (issue: Omit<ProofreadIssue, 'id' | 'chapterId' | 'chapterTitle'>) => {
      const id = `${ch.id}-${issue.type}-${issue.index}-${issue.matchText.slice(0, 16).replace(/\W+/g, '')}`;
      if (!ignoredSet.has(id)) {
        issues.push({ id, chapterId: ch.id, chapterTitle: `Ch. ${ch.number}: ${ch.title}`, ...issue });
      }
    };

    // 1. Passive voice
    const passiveRegex = /\b(was|were|is|are|been|being|be)\s+(\w+ed|broken|chosen|drawn|driven|forgotten|given|hidden|known|lost|written|struck|stolen|kept|built|torn|worn|found|seen|heard)\b/gi;
    let m: RegExpExecArray | null;
    while ((m = passiveRegex.exec(text)) !== null) {
      pushIssue({
        type: 'passive_voice',
        severity: 'style',
        matchText: m[0],
        context: getContext(text, m.index, m[0].length),
        message: 'Passive construction detected. Consider naming the actor directly for tighter prose.',
        index: m.index,
      });
    }

    // 2. Repeated consecutive words
    const dupRegex = /\b([a-zA-Z]{2,})\s+\1\b/gi;
    while ((m = dupRegex.exec(text)) !== null) {
      if (m[1].toLowerCase() === 'had' || m[1].toLowerCase() === 'that') continue;
      pushIssue({
        type: 'double_word',
        severity: 'error',
        matchText: m[0],
        replacement: m[1],
        context: getContext(text, m.index, m[0].length),
        message: `Repeated adjacent word "${m[1]}".`,
        index: m.index,
      });
    }

    // 3. Double spaces or bad punctuation spacing
    const spaceRegex = / {2,}/g;
    while ((m = spaceRegex.exec(text)) !== null) {
      pushIssue({
        type: 'typography',
        severity: 'warning',
        matchText: m[0],
        replacement: ' ',
        context: getContext(text, m.index, m[0].length),
        message: 'Multiple consecutive spaces found; typesetters require single word spacing.',
        index: m.index,
      });
    }

    // 4. Double hyphen instead of em-dash
    const dashRegex = / -- /g;
    while ((m = dashRegex.exec(text)) !== null) {
      pushIssue({
        type: 'typography',
        severity: 'warning',
        matchText: m[0],
        replacement: '—',
        context: getContext(text, m.index, m[0].length),
        message: 'Double hyphen used instead of typographic em-dash (—).',
        index: m.index,
      });
    }

    // 5. US / UK spelling variants
    for (const pair of US_UK_PAIRS) {
      const wrong = houseStyle === 'US' ? pair.uk : pair.us;
      const right = houseStyle === 'US' ? pair.us : pair.uk;
      if (safeTerms.has(wrong)) continue;
      const re = new RegExp(`\\b${wrong}\\b`, 'gi');
      while ((m = re.exec(text)) !== null) {
        const replacement = m[0][0] === m[0][0].toUpperCase() ? right[0].toUpperCase() + right.slice(1) : right;
        pushIssue({
          type: 'spelling_variant',
          severity: 'warning',
          matchText: m[0],
          replacement,
          context: getContext(text, m.index, m[0].length),
          message: `Variant spelling "${m[0]}" conflicts with ${houseStyle} house style ("${replacement}").`,
          index: m.index,
        });
      }
    }

    // 6. Adverbs (-ly)
    const advRegex = /\b([a-zA-Z]{4,}ly)\b/gi;
    while ((m = advRegex.exec(text)) !== null) {
      if (ADVERB_ALLOWLIST.has(m[1].toLowerCase())) continue;
      pushIssue({
        type: 'adverb',
        severity: 'style',
        matchText: m[1],
        context: getContext(text, m.index, m[1].length),
        message: `Consider replacing "${m[1]}" with a stronger, more specific verb.`,
        index: m.index,
      });
    }

    // 7. Filter words
    for (const fw of FILTER_WORDS) {
      const re = new RegExp(`\\b${fw}\\b`, 'gi');
      while ((m = re.exec(text)) !== null) {
        pushIssue({
          type: 'filter_word',
          severity: 'style',
          matchText: m[0],
          context: getContext(text, m.index, m[0].length),
          message: `Filter word "${m[0]}" distances the reader from immediate sensation.`,
          index: m.index,
        });
      }
    }

    // 8. Overly long / sticky sentences (> 36 words)
    const sentences = splitSentences(text);
    let cursor = 0;
    for (const s of sentences) {
      const wc = (s.match(/\b\w+\b/g) || []).length;
      const idx = text.indexOf(s.slice(0, Math.min(25, s.length)), cursor);
      if (idx >= 0) cursor = idx + s.length;
      if (wc > 36) {
        pushIssue({
          type: 'long_sentence',
          severity: 'warning',
          matchText: s.slice(0, 60) + '…',
          context: s.slice(0, 110) + (s.length > 110 ? '…' : ''),
          message: `Long sentence (${wc} words). Consider splitting for breath and cadence.`,
          index: Math.max(0, idx),
        });
      }
    }

    // 9. Echo words (same notable word appearing 3+ times inside a 220-char window)
    const lower = text.toLowerCase();
    const notableRegex = /\b([a-z]{5,})\b/g;
    const positions: Record<string, number[]> = {};
    while ((m = notableRegex.exec(lower)) !== null) {
      const w = m[1];
      if (STOP_WORDS.has(w) || safeTerms.has(w)) continue;
      positions[w] = positions[w] || [];
      positions[w].push(m.index);
    }
    for (const [word, idxs] of Object.entries(positions)) {
      if (idxs.length >= 3) {
        for (let i = 0; i <= idxs.length - 3; i++) {
          if (idxs[i + 2] - idxs[i] < 240) {
            pushIssue({
              type: 'echo',
              severity: 'style',
              matchText: word,
              context: getContext(text, idxs[i], word.length),
              message: `Word echo: "${word}" repeats 3× within a short paragraph span.`,
              index: idxs[i],
            });
            break;
          }
        }
      }
    }

    // 10. Cliché phrases
    for (const cl of CLICHES) {
      const idx = lower.indexOf(cl);
      if (idx >= 0) {
        pushIssue({
          type: 'cliche',
          severity: 'style',
          matchText: text.slice(idx, idx + cl.length),
          context: getContext(text, idx, cl.length),
          message: `Familiar cliché "${cl}" detected—swap for an image native to your world.`,
          index: idx,
        });
      }
    }
  }

  return issues.sort((a, b) => {
    const rank = { error: 0, warning: 1, style: 2 };
    return rank[a.severity] - rank[b.severity];
  });
}

export function normalizeTypography(text: string, houseStyle: 'US' | 'UK' = 'US'): string {
  let out = text
    .replace(/ {2,}/g, ' ')
    .replace(/ -- /g, '—')
    .replace(/--/g, '—')
    .replace(/\.\.\./g, '…')
    .replace(/(^|[\s(\[])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s(\[])'/g, '$1‘')
    .replace(/'/g, '’');

  for (const pair of US_UK_PAIRS) {
    const wrong = houseStyle === 'US' ? pair.uk : pair.us;
    const right = houseStyle === 'US' ? pair.us : pair.uk;
    const re = new RegExp(`\\b${wrong}\\b`, 'gi');
    out = out.replace(re, (match) =>
      match[0] === match[0].toUpperCase() ? right[0].toUpperCase() + right.slice(1) : right
    );
  }
  return out;
}
