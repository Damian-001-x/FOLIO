// Git-Style What-If Branching ("Manuscript Multiverse") with semantic pacing/word diff
import { BookProject, Chapter } from '../../types';
import { computeLineDiff, DiffLine } from '../scenes';
import { analyzeProseUnit } from './pacingEngine';

export interface BranchChapterState {
  chapterId: string;
  title: string;
  content: string;
  tensionScore: number;
}

export interface ManuscriptBranch {
  id: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
  updatedAt: string;
  chapters: BranchChapterState[];
}

export interface BranchSemanticDiff {
  chapterId: string;
  chapterTitle: string;
  mainWords: number;
  branchWords: number;
  deltaWords: number;
  mainDialoguePct: number;
  branchDialoguePct: number;
  deltaTension: number;
  lines: DiffLine[];
  changed: boolean;
}

const KEY_PREFIX = 'folio_branches_v1_';
const BRANCH_COLORS = ['#9a342d', '#2e6a4f', '#3b6d9c', '#6c4f9b', '#a87528', '#2b7a78'];

function countWords(text: string): number {
  const t = (text || '').trim();
  return t ? t.split(/\s+/).filter(Boolean).length : 0;
}

export function loadBranches(bookId: string): ManuscriptBranch[] {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + bookId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBranches(bookId: string, branches: ManuscriptBranch[]) {
  try {
    localStorage.setItem(KEY_PREFIX + bookId, JSON.stringify(branches));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function chapterContent(ch: Chapter): string {
  return ch.scenes && ch.scenes.length > 0
    ? ch.scenes.map((s) => s.content).join('\n\n* * *\n\n')
    : ch.content;
}

export function createBranchFromBook(
  book: BookProject,
  name: string,
  description: string,
  existingCount: number,
): ManuscriptBranch {
  const now = new Date().toISOString();
  return {
    id: `br-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || `Draft Branch ${existingCount + 1}`,
    description: description.trim() || 'Alternate what-if narrative direction.',
    color: BRANCH_COLORS[existingCount % BRANCH_COLORS.length],
    createdAt: now,
    updatedAt: now,
    chapters: book.chapters.map((ch) => ({
      chapterId: ch.id,
      title: ch.title,
      content: chapterContent(ch),
      tensionScore: ch.tensionScore,
    })),
  };
}

export function computeBranchDiff(mainCh: Chapter, brCh: BranchChapterState): BranchSemanticDiff {
  const mainText = chapterContent(mainCh);
  const brText = brCh.content;
  const mainWords = countWords(mainText);
  const branchWords = countWords(brText);
  const mP = analyzeProseUnit('m', mainCh.id, mainCh.number, mainCh.title, 'Main', mainText, mainCh.tensionScore, 50);
  const bP = analyzeProseUnit('b', mainCh.id, mainCh.number, mainCh.title, 'Branch', brText, brCh.tensionScore, 50);
  const lines = computeLineDiff(mainText, brText);
  const changed = mainText.trim() !== brText.trim() || mainCh.title !== brCh.title;

  return {
    chapterId: mainCh.id,
    chapterTitle: mainCh.title,
    mainWords,
    branchWords,
    deltaWords: branchWords - mainWords,
    mainDialoguePct: mP.dialoguePct,
    branchDialoguePct: bP.dialoguePct,
    deltaTension: bP.tensionScore - mP.tensionScore,
    lines,
    changed,
  };
}
