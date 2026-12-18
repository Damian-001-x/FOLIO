// Synthetic Beta-Reader Panel (Persona Reactions in the Margins + Confusion/Tension/Resonance curve)
import { Chapter } from '../../types';

export interface BetaPersona {
  id: string;
  name: string;
  archetype: string;
  focus: string;
  color: string;
  initials: string;
}

export interface BetaReaction {
  id: string;
  personaId: string;
  personaName: string;
  personaArchetype: string;
  personaColor: string;
  paragraphIndex: number;
  excerpt: string;
  sentiment: 'hook' | 'tension' | 'confusion' | 'drag' | 'praise';
  note: string;
  source: 'local' | 'ai';
}

export interface ParagraphCurvePoint {
  para: string;
  tension: number;
  confusion: number;
  resonance: number;
}

export interface BetaPanelReport {
  reactions: BetaReaction[];
  curve: ParagraphCurvePoint[];
  avgResonance: number;
  avgConfusion: number;
  verdictSummary: string;
}

export const BETA_PERSONAS: BetaPersona[] = [
  { id: 'thriller', name: 'Dev Patel', archetype: 'Genre Thriller Buff', focus: 'Hooks, stakes & page-turn momentum', color: '#9a342d', initials: 'DP' },
  { id: 'literary', name: 'Maren Solberg', archetype: 'Literary Line Critic', focus: 'Cadence, texture, imagery & subtext', color: '#6c4f9b', initials: 'MS' },
  { id: 'zerolore', name: 'Jonas Meyer', archetype: 'Zero-Lore First-Timer', focus: 'Clarity, pronoun tracking & lore overload', color: '#3b6d9c', initials: 'JM' },
  { id: 'modern', name: 'Nia Okafor', archetype: 'Fast-Paced Reader', focus: 'Dialogue punch, white space & energy', color: '#2e6a4f', initials: 'NO' },
  { id: 'structural', name: 'Arthur Hale', archetype: 'Structural Editor', focus: 'Scene goal, obstacle & turning beat', color: '#a87528', initials: 'AH' },
];

export function runLocalBetaPanel(chapter: Chapter, selectedPersonaIds: string[]): BetaPanelReport {
  const activePersonas = BETA_PERSONAS.filter((p) => selectedPersonaIds.includes(p.id));
  const raw = chapter.scenes && chapter.scenes.length > 0
    ? chapter.scenes.map((s) => s.content).join('\n\n')
    : chapter.content;
  const paragraphs = raw.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.length > 20);
  const reactions: BetaReaction[] = [];
  const curve: ParagraphCurvePoint[] = [];

  paragraphs.forEach((p, idx) => {
    const words = p.split(/\s+/).filter(Boolean).length;
    const hasQuote = /[“"][^”"]+[”"]/.test(p);
    const hasQuestion = p.includes('?');
    const pronounCount = (p.match(/\b(he|she|his|her|they|their|it)\b/gi) || []).length;
    const propCount = (p.match(/\b[A-Z][a-z]{3,}/g) || []).length;
    const sensory = (p.match(/\b(amber|brass|cold|salt|glow|fog|bell|knock|ink|glass|shadow|rain|silence|whisper)\b/gi) || []).length;

    const tension = Math.min(96, Math.max(18, Math.round(32 + (hasQuote ? 14 : 0) + (hasQuestion ? 12 : 0) + sensory * 5 + (idx === paragraphs.length - 1 ? 16 : 0))));
    const confusion = Math.min(90, Math.max(8, Math.round((pronounCount > 5 ? 28 : 10) + (propCount > 6 ? 26 : propCount * 3) + (words > 110 ? 18 : 0))));
    const resonance = Math.min(96, Math.max(24, Math.round(45 + sensory * 7 + (hasQuote ? 12 : 0) - Math.max(0, words - 110) * 0.22)));

    curve.push({ para: `P${idx + 1}`, tension, confusion, resonance });

    const excerpt = p.slice(0, 92) + (p.length > 92 ? '…' : '');
    const allow = (id: string) => activePersonas.some((a) => a.id === id);

    if (idx === 0 && allow('thriller')) {
      reactions.push({
        id: `beta-${idx}-thriller`,
        personaId: 'thriller',
        personaName: 'Dev Patel',
        personaArchetype: 'Genre Thriller Buff',
        personaColor: '#9a342d',
        paragraphIndex: idx,
        excerpt,
        sentiment: tension >= 50 ? 'hook' : 'drag',
        note: tension >= 50
          ? 'Strong sensory opening hook — mystery object/beat lands fast enough to keep me turning pages.'
          : 'Atmospheric start, though raising an explicit question or physical stake in the first two lines would hook harder.',
        source: 'local',
      });
    }
    if (sensory >= 3 && allow('literary')) {
      reactions.push({
        id: `beta-${idx}-literary`,
        personaId: 'literary',
        personaName: 'Maren Solberg',
        personaArchetype: 'Literary Line Critic',
        personaColor: '#6c4f9b',
        paragraphIndex: idx,
        excerpt,
        sentiment: 'praise',
        note: `Rich tactile texture (${sensory} sensory anchors). Check that metaphors stay restrained so the sharpest image breathes.`,
        source: 'local',
      });
    }
    if (confusion >= 48 && allow('zerolore')) {
      reactions.push({
        id: `beta-${idx}-zerolore`,
        personaId: 'zerolore',
        personaName: 'Jonas Meyer',
        personaArchetype: 'Zero-Lore First-Timer',
        personaColor: '#3b6d9c',
        paragraphIndex: idx,
        excerpt,
        sentiment: 'confusion',
        note: `Heavy proper-noun/pronoun density (${propCount} proper tokens, ${pronounCount} pronouns). A first-time reader may briefly pause to track who or what anchors this beat.`,
        source: 'local',
      });
    }
    if (words >= 95 && !hasQuote && allow('modern')) {
      reactions.push({
        id: `beta-${idx}-modern`,
        personaId: 'modern',
        personaName: 'Nia Okafor',
        personaArchetype: 'Fast-Paced Reader',
        personaColor: '#2e6a4f',
        paragraphIndex: idx,
        excerpt,
        sentiment: 'drag',
        note: `${words}-word block with no spoken interruption. Splitting into two beats or adding a sharp line of action keeps momentum snappy on mobile.`,
        source: 'local',
      });
    }
    if (idx === paragraphs.length - 1 && allow('structural')) {
      reactions.push({
        id: `beta-${idx}-structural`,
        personaId: 'structural',
        personaName: 'Arthur Hale',
        personaArchetype: 'Structural Editor',
        personaColor: '#a87528',
        paragraphIndex: idx,
        excerpt,
        sentiment: tension >= 55 ? 'tension' : 'drag',
        note: tension >= 55
          ? 'Effective closing turn — propels reader curiosity into the next scene.'
          : 'Scene exit resolves quietly; consider sharpening the unanswered question or cost to heighten forward pull.',
        source: 'local',
      });
    }
    if (hasQuote && idx > 0 && idx < paragraphs.length - 1 && allow('modern') && reactions.filter((r) => r.personaId === 'modern').length < 2) {
      reactions.push({
        id: `beta-${idx}-modern-q`,
        personaId: 'modern',
        personaName: 'Nia Okafor',
        personaArchetype: 'Fast-Paced Reader',
        personaColor: '#2e6a4f',
        paragraphIndex: idx,
        excerpt,
        sentiment: 'hook',
        note: 'Dialogue cracks the page open nicely here — voice energy pulls me right back into the scene.',
        source: 'local',
      });
    }
  });

  const avgResonance = curve.length ? Math.round(curve.reduce((a, b) => a + b.resonance, 0) / curve.length) : 0;
  const avgConfusion = curve.length ? Math.round(curve.reduce((a, b) => a + b.confusion, 0) / curve.length) : 0;
  const hooks = reactions.filter((r) => r.sentiment === 'hook' || r.sentiment === 'praise').length;
  const flags = reactions.filter((r) => r.sentiment === 'confusion' || r.sentiment === 'drag').length;

  return {
    reactions: reactions.slice(0, 14),
    curve,
    avgResonance,
    avgConfusion,
    verdictSummary: `${activePersonas.length} readers left ${reactions.length} margin notes (${hooks} strong beats, ${flags} clarity/pace notes).`,
  };
}
