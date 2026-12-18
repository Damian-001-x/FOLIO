// Multi-Cast Table Read Director Engine (segments narrator + characters + ambient mood)
import { Chapter, Character } from '../../types';
import { getCharacterMatchTokens } from './characterMatch';
import { SoundscapeId } from '../audio/ambientEngine';

export interface ScriptCue {
  id: string;
  speakerId: string; // 'narrator' or character.id
  speakerName: string;
  text: string;
  isDialogue: boolean;
  defaultPitch: number;
  defaultRate: number;
  color: string;
}

export interface CastVoiceSetting {
  speakerId: string;
  speakerName: string;
  voiceURI: string;
  pitch: number;
  rate: number;
  color: string;
}

const CAST_COLORS = ['#9a342d', '#2e6a4f', '#3b6d9c', '#a87528', '#6c4f9b', '#2b7a78'];

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchCharacter(before: string, after: string, characters: Character[], lastChar: Character | null): Character | null {
  for (const c of characters) {
    const toks = getCharacterMatchTokens(c);
    if (toks.length === 0) continue;
    const re = new RegExp(`\\b(${toks.map(escapeRe).join('|')})\\b`, 'i');
    if (re.test(after.slice(0, 75)) || re.test(before.slice(-85))) {
      return c;
    }
  }
  if (lastChar && /\b(he|she|they)\s+(said|asked|replied|whispered|murmured)\b/i.test(after.slice(0, 50))) {
    return lastChar;
  }
  return null;
}

export function detectAmbientMood(text: string): { id: SoundscapeId; reason: string } {
  const lower = text.toLowerCase();
  if (/\b(rain|harbor|quay|tide|fog|storm|water|damp|wet)\b/.test(lower)) {
    return { id: 'rain', reason: 'Harbor & weather cues detected' };
  }
  if (/\b(fire|hearth|ember|lamp|candle|smoke|warm|chimney)\b/.test(lower)) {
    return { id: 'fireplace', reason: 'Warm hearth & lamplight cues detected' };
  }
  if (/\b(train|carriage|rail|wheel|journey|road|midnight)\b/.test(lower)) {
    return { id: 'train', reason: 'Transit & rhythmic motion cues detected' };
  }
  if (/\b(archive|library|book|paper|ink|clock|study|pen|vellum)\b/.test(lower)) {
    return { id: 'library', reason: 'Archive & quiet study cues detected' };
  }
  return { id: 'brown', reason: 'Neutral warm bed for vocal clarity' };
}

export function buildTableReadScript(chapter: Chapter, characters: Character[]): {
  cues: ScriptCue[];
  castDefaults: CastVoiceSetting[];
  suggestedAmbient: { id: SoundscapeId; reason: string };
} {
  const prose = chapter.scenes && chapter.scenes.length > 0
    ? chapter.scenes.map((s) => s.content).join('\n\n')
    : chapter.content;

  const cues: ScriptCue[] = [];
  const quoteRe = /[“"]([^”"]+)[”"]/g;
  let lastIndex = 0;
  let lastChar: Character | null = null;
  let m: RegExpExecArray | null;
  let idx = 0;
  const charPitchMap = new Map<string, { pitch: number; rate: number; color: string }>();

  characters.forEach((c, i) => {
    const presetPitches = [1.08, 0.88, 0.96, 1.15, 0.82, 1.02];
    const presetRates = [0.98, 0.91, 1.04, 0.95, 0.9, 1.0];
    charPitchMap.set(c.id, {
      pitch: presetPitches[i % presetPitches.length],
      rate: presetRates[i % presetRates.length],
      color: CAST_COLORS[i % CAST_COLORS.length],
    });
  });

  while ((m = quoteRe.exec(prose)) !== null) {
    const nar = prose.slice(lastIndex, m.index).replace(/\s+/g, ' ').trim();
    if (nar.length > 1) {
      cues.push({
        id: `cue-${idx++}`,
        speakerId: 'narrator',
        speakerName: 'Narrator',
        text: nar,
        isDialogue: false,
        defaultPitch: 0.96,
        defaultRate: 0.95,
        color: '#6b6257',
      });
    }
    const before = prose.slice(Math.max(0, m.index - 95), m.index);
    const after = prose.slice(m.index + m[0].length, Math.min(prose.length, m.index + m[0].length + 95));
    const speaker = matchCharacter(before, after, characters, lastChar);
    if (speaker) lastChar = speaker;
    const style = speaker ? charPitchMap.get(speaker.id) : undefined;
    cues.push({
      id: `cue-${idx++}`,
      speakerId: speaker ? speaker.id : 'narrator',
      speakerName: speaker ? speaker.name : 'Dialogue',
      text: m[1].trim(),
      isDialogue: true,
      defaultPitch: style?.pitch ?? 1.04,
      defaultRate: style?.rate ?? 1.0,
      color: style?.color ?? '#9a342d',
    });
    lastIndex = m.index + m[0].length;
  }

  const tail = prose.slice(lastIndex).replace(/\s+/g, ' ').trim();
  if (tail.length > 1) {
    cues.push({
      id: `cue-${idx++}`,
      speakerId: 'narrator',
      speakerName: 'Narrator',
      text: tail,
      isDialogue: false,
      defaultPitch: 0.96,
      defaultRate: 0.95,
      color: '#6b6257',
    });
  }

  const usedSpeakerIds = Array.from(new Set(cues.map((c) => c.speakerId)));
  const castDefaults: CastVoiceSetting[] = usedSpeakerIds.map((id) => {
    const firstCue = cues.find((c) => c.speakerId === id)!;
    return {
      speakerId: id,
      speakerName: firstCue.speakerName,
      voiceURI: '',
      pitch: firstCue.defaultPitch,
      rate: firstCue.defaultRate,
      color: firstCue.color,
    };
  });

  return {
    cues,
    castDefaults,
    suggestedAmbient: detectAmbientMood(prose),
  };
}
