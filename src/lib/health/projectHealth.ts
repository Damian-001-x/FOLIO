import type { BookProject, ChapterStatus, NavModule } from '../../types';
export type ProjectHealthSeverity = 'attention' | 'review';

export interface ProjectHealthFinding {
  id: string;
  severity: ProjectHealthSeverity;
  title: string;
  detail: string;
  destination: NavModule;
  chapterId?: string;
}

const DRAFTED_STATUSES = new Set<ChapterStatus>([
  'drafting', 'first_draft', 'dev_edit', 'revision', 'line_edit', 'copyedit', 'proofread', 'typeset', 'ready', 'published',
]);

/**
 * Read-only structural checks for dangling story links and unfinished manuscript
 * metadata. These are prompts to review, never automatic canon changes.
 */
export function analyzeProjectHealth(book: BookProject): ProjectHealthFinding[] {
  const findings: ProjectHealthFinding[] = [];
  const chapterIds = new Set(book.chapters.map((chapter) => chapter.id));
  const characterIds = new Set(book.characters.map((character) => character.id));
  const codexIds = new Set(book.codex.map((entry) => entry.id));
  const plotThreadIds = new Set(book.plotThreads.map((thread) => thread.id));

  for (const chapter of book.chapters) {
    const chapterContent = typeof chapter.content === 'string' ? chapter.content : '';
    const synopsis = typeof chapter.synopsis === 'string' ? chapter.synopsis : '';
    if (DRAFTED_STATUSES.has(chapter.status) && !chapterContent.trim()) {
      findings.push({
        id: `empty-chapter:${chapter.id}`,
        severity: 'attention',
        title: `Chapter ${chapter.number} has no draft text`,
        detail: `“${chapter.title}” is marked ${chapter.status.replace(/_/g, ' ')} but contains no manuscript text. Check its stage or open it to continue drafting.`,
        destination: 'manuscript',
        chapterId: chapter.id,
      });
    }

    if (chapterContent.trim() && !synopsis.trim()) {
      findings.push({
        id: `missing-synopsis:${chapter.id}`,
        severity: 'review',
        title: `Chapter ${chapter.number} is missing a synopsis`,
        detail: `A short summary for “${chapter.title}” helps the manuscript map, continuity reviews, and AI context stay useful.`,
        destination: 'manuscript',
        chapterId: chapter.id,
      });
    }

    if (chapter.povCharacterId && !characterIds.has(chapter.povCharacterId)) {
      findings.push({
        id: `missing-pov:${chapter.id}`,
        severity: 'attention',
        title: `Chapter ${chapter.number} points to a missing POV character`,
        detail: `“${chapter.title}” references a character ID that is no longer in this book’s cast. Reassign the POV or restore the character.`,
        destination: 'manuscript',
        chapterId: chapter.id,
      });
    }

    const invalidCharacterLinks = new Set<string>();
    const invalidCodexLinks = new Set<string>();
    const collectLinks = (characterLinks: string[] = [], codexLinks: string[] = []) => {
      characterLinks.forEach((id) => { if (!characterIds.has(id)) invalidCharacterLinks.add(id); });
      codexLinks.forEach((id) => { if (!codexIds.has(id)) invalidCodexLinks.add(id); });
    };
    collectLinks(chapter.characterIds || [], chapter.codexIds || []);
    for (const scene of chapter.scenes || []) {
      collectLinks(scene.characterIds || [], scene.codexIds || []);
      if (scene.povCharacterId && !characterIds.has(scene.povCharacterId)) invalidCharacterLinks.add(scene.povCharacterId);
    }
    if (invalidCharacterLinks.size || invalidCodexLinks.size) {
      const broken: string[] = [];
      if (invalidCharacterLinks.size) broken.push(`${invalidCharacterLinks.size} missing character ${invalidCharacterLinks.size === 1 ? 'link' : 'links'}`);
      if (invalidCodexLinks.size) broken.push(`${invalidCodexLinks.size} missing Codex ${invalidCodexLinks.size === 1 ? 'link' : 'links'}`);
      findings.push({
        id: `broken-links:${chapter.id}`,
        severity: 'attention',
        title: `Chapter ${chapter.number} has broken story links`,
        detail: `${broken.join(' and ')} in “${chapter.title}”. Review the chapter and its scenes to reconnect or remove them.`,
        destination: 'manuscript',
        chapterId: chapter.id,
      });
    }
  }

  const brokenBeats = book.storyBeats.filter((beat) => beat.linkedChapterId && !chapterIds.has(beat.linkedChapterId));
  if (brokenBeats.length) {
    findings.push({
      id: 'broken-story-beats',
      severity: 'attention',
      title: `${brokenBeats.length} story beat${brokenBeats.length === 1 ? '' : 's'} point to deleted chapters`,
      detail: `Examples: ${brokenBeats.slice(0, 3).map((beat) => beat.label).join(', ')}. Reassign these beats in the Architect or clear the obsolete chapter links.`,
      destination: 'architect',
    });
  }

  const brokenTimelineEvents = (book.timelineEvents || []).filter((event) =>
    !chapterIds.has(event.chapterId) || !plotThreadIds.has(event.threadId) || (event.characterIds || []).some((id) => !characterIds.has(id))
  );
  if (brokenTimelineEvents.length) {
    findings.push({
      id: 'broken-timeline-events',
      severity: 'attention',
      title: `${brokenTimelineEvents.length} timeline event${brokenTimelineEvents.length === 1 ? '' : 's'} contain broken links`,
      detail: 'Some events refer to a removed chapter, plot thread, or character. Open the Architect timeline to repair or remove them.',
      destination: 'architect',
    });
  }

  const duplicateNames = [...new Set(book.characters
    .map((character) => character.name.trim().toLocaleLowerCase())
    .filter(Boolean)
    .filter((name, index, names) => names.indexOf(name) !== index))];
  if (duplicateNames.length) {
    findings.push({
      id: 'duplicate-character-names',
      severity: 'review',
      title: `${duplicateNames.length} character name${duplicateNames.length === 1 ? '' : 's'} appear more than once`,
      detail: `Check whether ${duplicateNames.slice(0, 3).map((name) => `“${name}”`).join(', ')} are intentional aliases or accidental duplicates.`,
      destination: 'characters',
    });
  }

  const emptyThreads = book.plotThreads.filter((thread) => !Object.values(thread.cells || {}).some((note) => typeof note === 'string' && note.trim()));
  if (emptyThreads.length) {
    findings.push({
      id: 'empty-plot-threads',
      severity: 'review',
      title: `${emptyThreads.length} plot thread${emptyThreads.length === 1 ? '' : 's'} have no chapter beats`,
      detail: `Examples: ${emptyThreads.slice(0, 3).map((thread) => thread.name).join(', ')}. Add a beat in the Architect or remove threads you no longer need.`,
      destination: 'architect',
    });
  }

  // Surface the most actionable findings first and cap the dashboard so a large
  // project stays scannable. The count can still report the full total.
  return findings.sort((a, b) =>
    (a.severity === b.severity ? 0 : a.severity === 'attention' ? -1 : 1)
  );
}
