// Canon Guard (Continuity & Plot-Hole Firewall) + Chekhov's Gun & Foreshadowing Ledger
import { BookProject } from '../../types';
import { getCharacterMatchTokens, getCharacterShortName } from './characterMatch';

export type CanonSeverity = 'conflict' | 'warning' | 'info';

export interface CanonFinding {
  id: string;
  severity: CanonSeverity;
  category: 'Descriptor Drift' | 'Timeline Order' | 'Cast Knowledge' | 'Codex Lore' | 'AI Continuity';
  title: string;
  detail: string;
  chapterId: string;
  chapterNumber: number;
  excerpt: string;
  sourceChapterId?: string;
  sourceExcerpt?: string;
  suggestedFix?: string;
  source: 'deterministic' | 'ai';
}

export interface ChekhovThread {
  id: string;
  motif: string;
  category: 'Object' | 'Mystery' | 'Promise' | 'Place / Relic';
  status: 'paid_off' | 'echoed' | 'dangling';
  occurrences: Array<{
    chapterId: string;
    chapterNumber: number;
    chapterTitle: string;
    stage: 'plant' | 'echo' | 'payoff';
    excerpt: string;
  }>;
}

export interface CanonReport {
  findings: CanonFinding[];
  threads: ChekhovThread[];
  checkedChapters: number;
  codexTermsChecked: number;
}

const COLOR_MATERIALS = [
  'crimson', 'amber', 'brass', 'copper', 'silver', 'gold', 'golden', 'emerald', 'green',
  'blue', 'cobalt', 'scarlet', 'white', 'ivory', 'black', 'obsidian', 'jade', 'iron', 'wood', 'wooden', 'glass', 'cedar',
];

const CURATED_OBJECTS = [
  'cylinder', 'compass', 'lantern', 'key', 'letter', 'wax', 'ring', 'astrolabe', 'ledger',
  'blade', 'knife', 'vial', 'locket', 'journal', 'map', 'seal', 'coin', 'clock', 'bell',
  'glass arch', 'memory-tide', 'archive', 'token', 'mirror', 'envelope',
];

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getExcerpt(text: string, index: number, radius = 64): string {
  const s = Math.max(0, index - radius);
  const e = Math.min(text.length, index + radius);
  return (s > 0 ? '…' : '') + text.slice(s, e).replace(/\s+/g, ' ').trim() + (e < text.length ? '…' : '');
}

export function runCanonAndChekhovScan(book: BookProject): CanonReport {
  const findings: CanonFinding[] = [];
  const chapterTexts = book.chapters.map((ch) => ({
    ch,
    text: ch.scenes && ch.scenes.length > 0 ? ch.scenes.map((s) => s.content).join('\n\n') : ch.content,
  }));

  // 1. Descriptor Drift across chapters for recurring physical objects
  const objectDescriptors = new Map<string, Array<{ adj: string; chapterId: string; chapterNumber: number; excerpt: string }>>();
  for (const obj of CURATED_OBJECTS) {
    for (const { ch, text } of chapterTexts) {
      const re = new RegExp(`\\b(${COLOR_MATERIALS.join('|')})\\s+(?:\\w+\\s+)?${escapeRe(obj)}\\b`, 'gi');
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        const adj = m[1].toLowerCase().replace('golden', 'gold').replace('wooden', 'wood');
        const list = objectDescriptors.get(obj) || [];
        list.push({ adj, chapterId: ch.id, chapterNumber: ch.number, excerpt: getExcerpt(text, m.index, 52) });
        objectDescriptors.set(obj, list);
      }
    }
  }

  for (const [obj, hits] of objectDescriptors.entries()) {
    const distinct = Array.from(new Set(hits.map((h) => h.adj)));
    const distinctChapters = new Set(hits.map((h) => h.chapterNumber));
    if (distinct.length >= 2 && distinctChapters.size >= 2) {
      const first = hits[0];
      const conflict = hits.find((h) => h.adj !== first.adj && h.chapterNumber !== first.chapterNumber);
      if (conflict) {
        findings.push({
          id: `canon-drift-${obj}`,
          severity: 'conflict',
          category: 'Descriptor Drift',
          title: `“${obj}” shifts from ${first.adj} to ${conflict.adj}`,
          detail: `Ch. ${first.chapterNumber} describes the ${obj} as "${first.adj}", whereas Ch. ${conflict.chapterNumber} calls it "${conflict.adj}". Confirm whether this is intentional transformation or continuity drift.`,
          chapterId: conflict.chapterId,
          chapterNumber: conflict.chapterNumber,
          excerpt: conflict.excerpt,
          sourceChapterId: first.chapterId,
          sourceExcerpt: first.excerpt,
          suggestedFix: `Harmonize "${conflict.adj} ${obj}" to "${first.adj} ${obj}" or explain the change on the page.`,
          source: 'deterministic',
        });
      }
    }
  }

  // 2. Character presence vs chapter assignment / sudden disappearance or premature mention
  for (const c of book.characters) {
    const first = getCharacterShortName(c);
    const tokens = getCharacterMatchTokens(c);
    const re = new RegExp(`\\b(${tokens.map(escapeRe).join('|')})\\b`, 'i');
    const appearedIn: number[] = [];
    for (const { ch, text } of chapterTexts) {
      if (re.test(text)) appearedIn.push(ch.number);
      const isTagged = ch.characterIds.includes(c.id);
      if (isTagged && !re.test(text) && text.trim().length > 80) {
        findings.push({
          id: `canon-unmentioned-${c.id}-${ch.id}`,
          severity: 'info',
          category: 'Cast Knowledge',
          title: `${c.name} tagged in Ch. ${ch.number} but absent from prose`,
          detail: `Chapter metadata links ${c.name} to "${ch.title}", yet neither their full name nor "${first}" appears in the chapter text.`,
          chapterId: ch.id,
          chapterNumber: ch.number,
          excerpt: ch.synopsis || ch.title,
          suggestedFix: 'Either weave their beat into the scene or untag them from the Inspector.',
          source: 'deterministic',
        });
      }
    }
    if (c.status === 'deceased' && appearedIn.length > 0) {
      const lastChNum = Math.max(...appearedIn);
      const chObj = book.chapters.find((x) => x.number === lastChNum);
      if (chObj) {
        findings.push({
          id: `canon-deceased-${c.id}`,
          severity: 'warning',
          category: 'Timeline Order',
          title: `Deceased character ${c.name} appears in Ch. ${lastChNum}`,
          detail: `${c.name}'s dossier marks status as "deceased". Verify Ch. ${lastChNum} treats this as a flashback, memory, or ghost rather than a live action.`,
          chapterId: chObj.id,
          chapterNumber: lastChNum,
          excerpt: chObj.synopsis || chObj.title,
          source: 'deterministic',
        });
      }
    }
  }

  // 3. Codex spelling / naming consistency check (ignore leading article casing like "the Great Glass Arch")
  const stripLeadingArticle = (s: string) => s.replace(/^(the|a|an)\s+/i, '');
  for (const entry of book.codex) {
    const base = entry.name.trim();
    if (base.length < 4) continue;
    const baseCore = stripLeadingArticle(base);
    const escaped = escapeRe(base);
    const flexPattern = escaped.replace(/\\-|\\s+/g, '[-\\s]');
    const flexRe = new RegExp(`\\b(${flexPattern})\\b`, 'gi');
    for (const { ch, text } of chapterTexts) {
      let m: RegExpExecArray | null;
      while ((m = flexRe.exec(text)) !== null) {
        const matched = m[1];
        const matchedCore = stripLeadingArticle(matched);
        if (matched !== base && matched.toLowerCase() === base.toLowerCase()) {
          // Skip benign mid-sentence lowercase articles ("the Great Glass Arch" vs "The Great Glass Arch")
          if (matchedCore === baseCore) continue;
          // Proper-noun casing mismatch inside the core term
          if (baseCore[0] === baseCore[0].toUpperCase() && matchedCore !== baseCore) {
            findings.push({
              id: `canon-codex-case-${entry.id}-${ch.id}`,
              severity: 'warning',
              category: 'Codex Lore',
              title: `Codex term casing: “${matched}” vs “${base}”`,
              detail: `World Codex defines "${base}" as a proper entry (${entry.category}). Ch. ${ch.number} writes "${matched}".`,
              chapterId: ch.id,
              chapterNumber: ch.number,
              excerpt: getExcerpt(text, m.index, 48),
              suggestedFix: `Update "${matched}" to canonical "${base}" or lower-case the Codex entry.`,
              source: 'deterministic',
            });
            break;
          }
        }
      }
    }
  }

  // 4. Chekhov's Gun & Foreshadowing Ledger
  const threads: ChekhovThread[] = [];
  const candidateMotifs: Array<{ term: string; category: ChekhovThread['category'] }> = [
    ...book.codex.slice(0, 12).map((e) => ({ term: e.name, category: (e.category === 'artifact' ? 'Object' : 'Place / Relic') as ChekhovThread['category'] })),
    ...CURATED_OBJECTS.map((o) => ({ term: o, category: 'Object' as const })),
  ];
  const seen = new Set<string>();
  const lastChapterNum = book.chapters.length ? Math.max(...book.chapters.map((c) => c.number)) : 1;

  for (const cand of candidateMotifs) {
    const key = cand.term.toLowerCase();
    if (seen.has(key) || cand.term.length < 3) continue;
    seen.add(key);
    const re = new RegExp(`\\b${escapeRe(cand.term)}\\b`, 'i');
    const hits: ChekhovThread['occurrences'] = [];

    for (const { ch, text } of chapterTexts) {
      const m = re.exec(text);
      if (m && m.index !== undefined) {
        hits.push({
          chapterId: ch.id,
          chapterNumber: ch.number,
          chapterTitle: ch.title,
          stage: 'echo',
          excerpt: getExcerpt(text, m.index, 52),
        });
      }
    }

    if (hits.length === 0) continue;
    hits[0].stage = 'plant';
    let status: ChekhovThread['status'] = 'dangling';
    if (hits.length >= 2) {
      const latest = hits[hits.length - 1];
      const payoffNearEnd = latest.chapterNumber >= Math.max(2, lastChapterNum - 1);
      if (payoffNearEnd || hits.length >= 3) {
        latest.stage = 'payoff';
        status = 'paid_off';
      } else {
        status = 'echoed';
      }
    } else if (hits[0].chapterNumber <= Math.max(1, Math.floor(lastChapterNum / 2))) {
      status = 'dangling';
    } else {
      status = 'echoed';
    }

    threads.push({
      id: `chekhov-${key.replace(/\s+/g, '-')}`,
      motif: cand.term.charAt(0).toUpperCase() + cand.term.slice(1),
      category: cand.category,
      status,
      occurrences: hits,
    });
  }

  // Also scan promise/mystery lines inside early chapters
  for (const { ch, text } of chapterTexts.slice(0, Math.max(1, Math.ceil(chapterTexts.length / 2)))) {
    const m = /([^.!?\n]*\b(warning|promise|never|secret|whatever floats|who threw|missing|hidden)\b[^.!?\n]*[.!?])/i.exec(text);
    if (m && m.index !== undefined && m[1].trim().length > 20) {
      const snippet = m[1].trim();
      threads.push({
        id: `chekhov-promise-${ch.id}`,
        motif: `Ch. ${ch.number} Hook / Warning`,
        category: 'Promise',
        status: chapterTexts.length > 1 && ch.number < lastChapterNum ? 'echoed' : 'dangling',
        occurrences: [{
          chapterId: ch.id,
          chapterNumber: ch.number,
          chapterTitle: ch.title,
          stage: 'plant',
          excerpt: snippet.slice(0, 110) + (snippet.length > 110 ? '…' : ''),
        }],
      });
    }
  }

  threads.sort((a, b) => {
    const rank = { dangling: 0, echoed: 1, paid_off: 2 };
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
    return b.occurrences.length - a.occurrences.length;
  });

  return {
    findings,
    threads: threads.slice(0, 20),
    checkedChapters: book.chapters.length,
    codexTermsChecked: book.codex.length,
  };
}
