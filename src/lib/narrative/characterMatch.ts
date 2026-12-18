// Shared honorific- & stopword-safe character name matcher for Narrative Intelligence engines
import { Character } from '../../types';

const HONORIFICS = new Set([
  'the', 'a', 'an', 'of', 'captain', 'capt', 'archivist', 'lord', 'lady', 'sir', 'dame',
  'master', 'doctor', 'dr', 'professor', 'prof', 'king', 'queen', 'prince', 'princess',
  'general', 'admiral', 'commander', 'inspector', 'detective', 'father', 'mother', 'elder',
  'old', 'young', 'great', 'high', 'chief', 'brother', 'sister', 'magistrate', 'warden',
]);

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Returns a human-friendly short name skipping leading honorifics ("Captain Henrik Voss" -> "Henrik"). */
export function getCharacterShortName(c: Character): string {
  const parts = c.name.trim().split(/\s+/).filter(Boolean);
  for (const p of parts) {
    if (!HONORIFICS.has(p.toLowerCase().replace(/[^a-z]/g, ''))) {
      return p;
    }
  }
  return parts[parts.length - 1] || c.name;
}

/** Returns safe, high-signal regex tokens (full name, given name, surname, non-stopword alias words). */
export function getCharacterMatchTokens(c: Character): string[] {
  const raw = [
    c.name,
    ...c.name.split(/\s+/),
    ...(c.aliases || []),
    ...(c.aliases || []).flatMap((a) => a.split(/\s+/)),
  ];
  const out = new Set<string>();
  for (const tok of raw) {
    const clean = tok.trim();
    const key = clean.toLowerCase().replace(/[^a-z]/g, '');
    if (key.length < 3) continue;
    if (HONORIFICS.has(key)) continue;
    out.add(clean);
  }
  return Array.from(out).sort((a, b) => b.length - a.length);
}
