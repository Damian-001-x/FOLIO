import { BookProject, Chapter, PlotTimelineEvent, Scene } from '../types';

export const SCENE_LABEL_COLORS = [
  { id: '#9a342d', name: 'Oxblood' },
  { id: '#a87528', name: 'Antique Brass' },
  { id: '#2e6a4f', name: 'Sage' },
  { id: '#3b6d9c', name: 'Harbor Slate' },
  { id: '#6c4f9b', name: 'Plum' },
  { id: '#2b7a78', name: 'Sea Glass' },
  { id: '#b4692c', name: 'Amber' },
  { id: '#7b7063', name: 'Stone' },
];

export function joinScenesToContent(scenes: Scene[]): string {
  return scenes
    .map((s) => s.content.trim())
    .filter(Boolean)
    .join('\n\n* * *\n\n');
}

export function splitChapterIntoInitialScenes(ch: Chapter): Scene[] {
  if (ch.scenes && ch.scenes.length > 0) return ch.scenes;
  const raw = ch.content || '';
  const explicitParts = raw
    .split(/\n\s*(?:\*\s*\*\s*\*|\*\*\*|✦\s*✦\s*✦|---)\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (explicitParts.length >= 2) {
    return explicitParts.map((part, i) => ({
      id: `${ch.id}-sc-${i + 1}`,
      title: i === 0 ? `${ch.title} — Opening` : `Scene ${i + 1}`,
      summary: i === 0 ? ch.synopsis || 'Opening beat establishing tone and conflict.' : 'Continuation scene advancing stakes and turning point.',
      content: part,
      status: ch.status,
      povCharacterId: ch.povCharacterId,
      settingId: ch.settingId,
      timelineLabel: ch.timelineLabel,
      targetWords: Math.max(600, Math.round(ch.targetWords / explicitParts.length)),
      labelColor: ch.labelColor || SCENE_LABEL_COLORS[i % SCENE_LABEL_COLORS.length].id,
      tensionScore: Math.min(10, Math.max(1, ch.tensionScore + (i === explicitParts.length - 1 ? 1 : 0))),
      notes: i === 0 ? ch.notes : '',
      characterIds: ch.characterIds,
      codexIds: ch.codexIds,
      updatedAt: ch.updatedAt,
    }));
  }

  // If long enough without explicit breaks, still keep clean 1-scene wrapper so prose stays exact
  return [
    {
      id: `${ch.id}-sc-1`,
      title: ch.subtitle || `${ch.title} — Main Scene`,
      summary: ch.synopsis || 'Primary scene unit.',
      content: raw,
      status: ch.status,
      povCharacterId: ch.povCharacterId,
      settingId: ch.settingId,
      timelineLabel: ch.timelineLabel,
      targetWords: ch.targetWords,
      labelColor: ch.labelColor || SCENE_LABEL_COLORS[(ch.number - 1) % SCENE_LABEL_COLORS.length].id,
      tensionScore: ch.tensionScore,
      notes: ch.notes,
      characterIds: ch.characterIds,
      codexIds: ch.codexIds,
      updatedAt: ch.updatedAt,
    },
  ];
}

export function deriveInitialTimelineEvents(book: BookProject): PlotTimelineEvent[] {
  if (book.timelineEvents && book.timelineEvents.length > 0) return book.timelineEvents;
  const events: PlotTimelineEvent[] = [];
  let order = 1;
  for (const thread of book.plotThreads) {
    for (const ch of book.chapters) {
      const note = thread.cells[ch.id]?.trim();
      if (!note) continue;
      const firstSentence = note.split(/[.!?;]/)[0]?.trim() || note.slice(0, 42);
      events.push({
        id: `tl-${thread.id}-${ch.id}`,
        threadId: thread.id,
        chapterId: ch.id,
        title: firstSentence.slice(0, 48),
        description: note,
        color: thread.color,
        characterIds: ch.characterIds.slice(0, 2),
        order: order++,
      });
    }
  }
  return events;
}

export function hydrateBook(book: BookProject): BookProject {
  const chapters = book.chapters.map((ch) => {
    const scenes = splitChapterIntoInitialScenes(ch);
    return {
      ...ch,
      labelColor: ch.labelColor || SCENE_LABEL_COLORS[(ch.number - 1) % SCENE_LABEL_COLORS.length].id,
      scenes,
      content: ch.scenes && ch.scenes.length > 0 ? joinScenesToContent(scenes) : ch.content,
    };
  });

  const characters = book.characters.map((c) => ({
    ...c,
    personalityTraits: c.personalityTraits ?? deriveDefaultTraits(c.role, c.psychology.archetype),
    flaws: c.flaws ?? deriveDefaultFlaws(c.psychology.misbeliefLie, c.role),
    virtues: c.virtues ?? deriveDefaultVirtues(c.psychology.coreDesire, c.role),
    portraitGallery: c.portraitGallery ?? (c.portraitUrl ? [{
      id: `pg-init-${c.id}`,
      url: c.portraitUrl,
      style: 'Literary Oil Painting',
      provider: 'Studio Seed',
      prompt: c.visualSpecs.aiImagePrompt,
      createdAt: book.updatedAt,
    }] : []),
  }));

  return {
    ...book,
    chapters,
    characters,
    timelineEvents: deriveInitialTimelineEvents({ ...book, chapters }),
  };
}

function deriveDefaultTraits(role: string, archetype: string): string[] {
  const base = archetype ? [archetype.split('/')[0].trim()] : [];
  if (role === 'protagonist') return [...base, 'Observant', 'Tenacious', 'Guarded'];
  if (role === 'antagonist') return [...base, 'Measured', 'Charismatic', 'Ruthless'];
  if (role === 'mentor') return [...base, 'Patient', 'Cryptic', 'Steadfast'];
  if (role === 'ally') return [...base, 'Principled', 'Loyal', 'Dry-witted'];
  return [...base, 'Resourceful', 'Curious'];
}

function deriveDefaultFlaws(lie: string, role: string): string[] {
  if (role === 'protagonist') return ['Over-relies on self-protection', 'Refuses to ask for help'];
  if (role === 'antagonist') return ['Confuses control with mercy', 'Dismisses quiet dissent'];
  if (role === 'mentor') return ['Withholds dangerous truths too long'];
  if (lie) return [lie.split('.')[0].slice(0, 52)];
  return ['Impulsive under pressure'];
}

function deriveDefaultVirtues(_desire: string, role: string): string[] {
  if (role === 'protagonist') return ['Precision under crisis', 'Fierce memory for justice'];
  if (role === 'antagonist') return ['Strategic clarity', 'Institutional discipline'];
  if (role === 'mentor') return ['Historical perspective', 'Quiet courage'];
  return ['Adaptable loyalty', 'Quick synthesis'];
}

/** Simple line-level diff for Snapshot comparisons */
export interface DiffLine {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

export function computeLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const a = beforeText.split('\n');
  const b = afterText.split('\n');
  const m = a.length;
  const n = b.length;
  // Cap DP size for huge chapters
  if (m * n > 250000) {
    const out: DiffLine[] = [];
    const max = Math.max(m, n);
    for (let i = 0; i < max; i++) {
      if (a[i] === b[i]) out.push({ kind: 'same', text: a[i] ?? '' });
      else {
        if (a[i] !== undefined) out.push({ kind: 'removed', text: a[i] });
        if (b[i] !== undefined) out.push({ kind: 'added', text: b[i] });
      }
    }
    return out;
  }
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: 'removed', text: a[i] });
      i++;
    } else {
      out.push({ kind: 'added', text: b[j] });
      j++;
    }
  }
  while (i < m) out.push({ kind: 'removed', text: a[i++] });
  while (j < n) out.push({ kind: 'added', text: b[j++] });
  return out;
}

/** Scene-safe replacement: mutates the first scene containing `matchText` and rebuilds `content` so edits never get wiped on the next scene save. */
export function replaceTextInChapter(
  ch: Chapter,
  matchText: string,
  replacement: string,
): Pick<Chapter, 'content' | 'scenes'> {
  if (ch.scenes && ch.scenes.length > 0) {
    let replaced = false;
    const scenes = ch.scenes.map((s) => {
      if (!replaced && s.content.includes(matchText)) {
        replaced = true;
        return { ...s, content: s.content.replace(matchText, replacement), updatedAt: new Date().toISOString() };
      }
      return s;
    });
    if (replaced) {
      return { scenes, content: joinScenesToContent(scenes) };
    }
    return { scenes, content: ch.content.replace(matchText, replacement) };
  }
  return { scenes: ch.scenes, content: ch.content.replace(matchText, replacement) };
}

/** Scene-safe append: appends new prose to the final scene (or chapter content) so Corkboard, Outliner, and Editor stay synced. */
export function appendTextToChapter(
  ch: Chapter,
  addition: string,
): Pick<Chapter, 'content' | 'scenes'> {
  const clean = addition.trim();
  if (!clean) return { scenes: ch.scenes, content: ch.content };
  if (ch.scenes && ch.scenes.length > 0) {
    const lastIdx = ch.scenes.length - 1;
    const scenes = ch.scenes.map((s, idx) =>
      idx === lastIdx
        ? {
            ...s,
            content: s.content.trimEnd() ? `${s.content.trimEnd()}\n\n${clean}` : clean,
            updatedAt: new Date().toISOString(),
          }
        : s
    );
    return { scenes, content: joinScenesToContent(scenes) };
  }
  return {
    scenes: ch.scenes,
    content: ch.content.trimEnd() ? `${ch.content.trimEnd()}\n\n${clean}` : clean,
  };
}

/** Scene-safe transform: applies a pure string transform (e.g. typography normalization) across every scene and rebuilds `content`. */
export function transformTextInChapter(
  ch: Chapter,
  transform: (text: string) => string,
): Pick<Chapter, 'content' | 'scenes'> {
  if (ch.scenes && ch.scenes.length > 0) {
    const scenes = ch.scenes.map((s) => ({
      ...s,
      content: transform(s.content),
      updatedAt: new Date().toISOString(),
    }));
    return { scenes, content: joinScenesToContent(scenes) };
  }
  return { scenes: ch.scenes, content: transform(ch.content) };
}
