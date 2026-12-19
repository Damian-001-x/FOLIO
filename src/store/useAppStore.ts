import { create } from 'zustand';
import {
  AIPersonaRole,
  AIProviderSettings,
  AIRunRecord,
  AppState,
  ArcReviewer,
  BookProject,
  Chapter,
  ChapterStatus,
  Character,
  CodexEntry,
  EcosystemSettings,
  EditorialComment,
  EditorPreferences,
  NavModule,
  OutsourcedItem,
  PipelineTask,
  PlotTimelineEvent,
  PublishingChecklistItem,
  PublishingMetadata,
  Scene,
  StoryBeat,
  StoryFramework,
  TeamRole,
  TrackedSuggestion,
  WritingActivityDay,
} from '../types';
import { SEED_BOOK_ID, SEED_BOOKS, countWords, createFrameworkBeats } from '../data/seedData';
import { STUDIO_ASSETS } from '../data/embeddedAssets';
import { hydrateBook, joinScenesToContent, replaceTextInChapter, SCENE_LABEL_COLORS, splitChapterIntoInitialScenes } from '../lib/scenes';
import type { ImportedChapterDraft } from '../lib/import/importers';

export const APP_STORAGE_KEY = 'folio_publishing_suite_v1';
const STORAGE_KEY = APP_STORAGE_KEY;

function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function localDayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function syncScenesWithChapterContent(chapter: Chapter, content: string): Scene[] {
  const generated = splitChapterIntoInitialScenes({ ...chapter, content, scenes: undefined });
  const existing = chapter.scenes || [];
  const updatedAt = new Date().toISOString();
  return generated.map((scene, index) => existing[index]
    ? { ...existing[index], content: scene.content, updatedAt }
    : scene);
}

const DEFAULT_AI_SETTINGS: AIProviderSettings = {
  activeProvider: 'openai',
  dossierProvider: 'openai',
  imageProvider: 'openai',
  outsourceUseGemini: true,
  openaiKey: '',
  openaiModel: 'gpt-4o-mini',
  openaiDossierModel: 'gpt-4o',
  openaiImageModel: 'gpt-image-1',
  anthropicKey: '',
  anthropicModel: 'claude-3-5-sonnet-latest',
  geminiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  geminiImageModel: 'gemini-nano-banana-3',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'llama3.2',
  roleRouting: {
    coauthor: 'openai',
    dev_editor: 'openai',
    line_editor: 'openai',
    dialogue_coach: 'openai',
    continuity: 'openai',
    art_director: 'openai',
    researcher: 'openai',
    publicist: 'openai',
  },
  temperature: 0.72,
};

const DEFAULT_ECOSYSTEM: EcosystemSettings = {
  supabaseUrl: 'https://lplvedazmkylwaxrffgg.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxwbHZlZGF6bWt5bHdheHJmZmdnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0MjE2MzgsImV4cCI6MjExMjk5NzYzOH0.eXNCBMLAnI_sre38blolP8_dIn0_NwDm83v7_Ny1AlQ',
  supabaseConnected: true,
  googleDriveFolderId: '1a1sAqDp3C4m_ReGWWY0n5P3VXSdoCMfc',
  googleDriveConnected: true,
  linearApiKey: '',
  linearTeamKey: 'OMN',
  linearConnected: true,
  vercelDeployUrl: 'https://folio-publishing-suite.vercel.app',
};

const DEFAULT_EDITOR_PREFS: EditorPreferences = {
  fontFamily: 'newsreader',
  fontSize: 18,
  lineHeight: 1.85,
  measureWidth: 'medium',
  typewriterMode: false,
  spellcheckHighlight: true,
  mentionHighlight: true,
  dailyWordGoal: 1500,
  wordsWrittenToday: 0,
  sessionTargetWords: 1000,
  sessionStartedWords: 0,
  sessionStartedAt: new Date().toISOString(),
};

function loadInitialPersisted(): Partial<AppState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.books) && parsed.books.length > 0) {
      // Auto-migrate retired Google Gemini / Imagen model IDs from older sessions
      if (parsed.aiSettings) {
        const legacyText = ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-2.5-pro'];
        if (legacyText.includes(parsed.aiSettings.geminiModel)) {
          parsed.aiSettings.geminiModel = 'gemini-3.5-flash-lite';
        }
        const legacyImg = ['imagen-3.0-generate-002', 'gemini-2.0-flash-exp-image-generation'];
        if (legacyImg.includes(parsed.aiSettings.geminiImageModel)) {
          parsed.aiSettings.geminiImageModel = 'gemini-nano-banana-3';
        }
      }
      const writingActivity = parsed.writingActivity && typeof parsed.writingActivity === 'object' ? parsed.writingActivity : {};
      const todayActivity = writingActivity[localDayKey()] || { wordsAdded: 0, wordsRemoved: 0, edits: 0 };
      parsed.writingActivity = writingActivity;
      // Replace any historical demo/session counter with actual saved writing activity.
      parsed.editorPrefs = {
        ...(parsed.editorPrefs || {}),
        ...DEFAULT_EDITOR_PREFS,
        ...(parsed.editorPrefs || {}),
        wordsWrittenToday: Number(todayActivity.wordsAdded) || 0,
      };
      return parsed;
    }
  } catch {
    // ignore corrupt storage
  }
  return {};
}

interface AppActions {
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;
  setActiveNav: (nav: NavModule) => void;
  toggleSidebar: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleFocusMode: () => void;
  setActiveRole: (role: TeamRole) => void;
  pushToast: (message: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
  dismissToast: (id: string) => void;

  // Books
  selectBook: (bookId: string) => void;
  createBook: (payload: { title: string; subtitle: string; genre: string; targetTotalWords: number; authorName: string }) => void;
  updateBook: (bookId: string, patch: Partial<Omit<BookProject, 'id' | 'metadata'>> & { metadata?: Partial<PublishingMetadata> }) => void;
  duplicateBook: (bookId: string) => void;
  deleteBook: (bookId: string) => void;
  importBookJson: (book: BookProject) => void;
  importChapters: (drafts: ImportedChapterDraft[], mode: 'append' | 'replace_active') => void;
  importCharacters: (items: Character[]) => void;
  importCodexEntries: (items: Array<Omit<CodexEntry, 'id'>>) => void;
  addOutsourcedItems: (items: OutsourcedItem[]) => void;
  updateOutsourcedItem: (id: string, patch: Partial<OutsourcedItem>) => void;
  importPipelineTasks: (items: Array<Omit<PipelineTask, 'id'>>) => void;
  importArcReviewers: (items: Array<Omit<ArcReviewer, 'id'>>) => void;
  importBeats: (items: Array<Omit<StoryBeat, 'id'>>) => void;
  resetDemoData: () => void;

  // Chapters & Scenes (Scrivener-style binder)
  selectChapter: (chapterId: string) => void;
  selectScene: (chapterId: string, sceneId: string) => void;
  createChapter: (partTitle?: string) => void;
  updateChapter: (chapterId: string, patch: Partial<Chapter>) => void;
  deleteChapter: (chapterId: string) => void;
  moveChapter: (chapterId: string, direction: 'up' | 'down') => void;
  reorderChapter: (fromChapterId: string, toChapterId: string) => void;
  createScene: (chapterId: string, title?: string) => void;
  updateScene: (chapterId: string, sceneId: string, patch: Partial<Scene>) => void;
  deleteScene: (chapterId: string, sceneId: string) => void;
  moveScene: (fromChapterId: string, sceneId: string, toChapterId: string, toIndex: number) => void;
  createSnapshot: (chapterId: string, label: string) => void;
  restoreSnapshot: (chapterId: string, snapshotId: string) => void;
  deleteSnapshot: (chapterId: string, snapshotId: string) => void;

  // Characters
  selectCharacter: (characterId: string) => void;
  createCharacter: (name: string, role?: Character['role']) => void;
  updateCharacter: (characterId: string, patch: Partial<Character>) => void;
  deleteCharacter: (characterId: string) => void;

  // Codex
  selectCodex: (codexId: string) => void;
  createCodexEntry: (entry: Omit<CodexEntry, 'id'>) => void;
  updateCodexEntry: (codexId: string, patch: Partial<CodexEntry>) => void;
  deleteCodexEntry: (codexId: string) => void;

  // Story Architect
  setStoryFramework: (framework: StoryFramework) => void;
  toggleBeatComplete: (beatId: string) => void;
  updateBeat: (beatId: string, patch: { label?: string; description?: string; linkedChapterId?: string; targetPercent?: number }) => void;
  addBeat: (act: string, label: string, description: string, targetPercent: number) => void;
  updatePlotCell: (threadId: string, chapterId: string, value: string) => void;
  addPlotThread: (name: string, type: 'main' | 'subplot' | 'character' | 'mystery' | 'theme', color: string) => void;
  addTimelineEvent: (event: Omit<PlotTimelineEvent, 'id'>) => void;
  updateTimelineEvent: (eventId: string, patch: Partial<PlotTimelineEvent>) => void;
  deleteTimelineEvent: (eventId: string) => void;

  // Editorial Comments & Tracked Changes
  addComment: (comment: Omit<EditorialComment, 'id' | 'createdAt' | 'replies' | 'status'>) => void;
  replyToComment: (commentId: string, body: string) => void;
  toggleCommentStatus: (commentId: string) => void;
  deleteComment: (commentId: string) => void;
  addSuggestion: (suggestion: Omit<TrackedSuggestion, 'id' | 'createdAt' | 'status'>) => void;
  resolveSuggestion: (suggestionId: string, action: 'accepted' | 'rejected') => void;

  // Production Pipeline
  addPipelineTask: (task: Omit<PipelineTask, 'id'>) => void;
  updatePipelineTask: (taskId: string, patch: Partial<PipelineTask>) => void;
  deletePipelineTask: (taskId: string) => void;

  // Publishing Metadata
  updateMetadata: (patch: Partial<PublishingMetadata>) => void;
  toggleChecklistItem: (itemId: string) => void;
  addChecklistItem: (item: Omit<PublishingChecklistItem, 'id'>) => void;
  addArcReviewer: (reviewer: Omit<ArcReviewer, 'id'>) => void;
  updateArcReviewer: (id: string, patch: Partial<ArcReviewer>) => void;
  deleteArcReviewer: (id: string) => void;

  // Proofreading & Settings
  ignoreProofIssue: (issueId: string) => void;
  clearIgnoredProofIssues: () => void;
  addAIRun: (run: Omit<AIRunRecord, 'id' | 'timestamp'>) => string;
  updateAISettings: (patch: Partial<AIProviderSettings>) => void;
  updateRoleRouting: (role: AIPersonaRole, provider: AIProviderSettings['activeProvider']) => void;
  updateEcosystem: (patch: Partial<EcosystemSettings>) => void;
  updateEditorPrefs: (patch: Partial<EditorPreferences>) => void;
  recordWritingActivity: (wordDelta: number, bookId: string) => void;
  resetSessionGoal: () => void;
}

const persisted = loadInitialPersisted();
const rawInitialBooks = persisted.books && persisted.books.length > 0 ? persisted.books : SEED_BOOKS;
const initialBooks = rawInitialBooks.map(hydrateBook);
const initialActiveBook = initialBooks.find((b) => b.id === persisted.activeBookId) || initialBooks[0];

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function persistAppSnapshot(state: AppState) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const payload = {
        theme: state.theme,
        activeRole: state.activeRole,
        books: state.books,
        deletedBookTombstones: state.deletedBookTombstones,
        activeBookId: state.activeBookId,
        activeChapterId: state.activeChapterId,
        activeSceneId: state.activeSceneId,
        activeCharacterId: state.activeCharacterId,
        activeCodexId: state.activeCodexId,
        ignoredProofIssueIds: state.ignoredProofIssueIds,
        aiSettings: {
          ...state.aiSettings,
          openaiKey: '',
          anthropicKey: '',
          geminiKey: '',
        },
        ecosystem: {
          ...state.ecosystem,
          linearApiKey: '',
        },
        editorPrefs: state.editorPrefs,
        writingActivity: state.writingActivity,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors gracefully
    }
  }, 220);
}

export const useAppStore = create<AppState & AppActions>((set, get) => {
  const updateActiveBook = (updater: (book: BookProject) => BookProject) => {
    set((state) => {
      const now = new Date().toISOString();
      const books = state.books.map((b) =>
        b.id === state.activeBookId ? { ...updater(b), updatedAt: now } : b
      );
      const next = { ...state, books, lastSavedAt: now };
      persistAppSnapshot(next);
      return { books, lastSavedAt: now };
    });
  };

  return {
    theme: persisted.theme || 'light',
    activeNav: 'dashboard',
    sidebarCollapsed: false,
    commandPaletteOpen: false,
    focusMode: false,
    activeRole: persisted.activeRole || 'author',
    books: initialBooks,
    deletedBookTombstones: persisted.deletedBookTombstones || {},
    activeBookId: initialActiveBook.id,
    activeChapterId: persisted.activeChapterId || initialActiveBook.chapters[0]?.id || '',
    activeSceneId: persisted.activeSceneId || initialActiveBook.chapters[0]?.scenes?.[0]?.id || '',
    activeCharacterId: persisted.activeCharacterId || initialActiveBook.characters[0]?.id || '',
    activeCodexId: persisted.activeCodexId || initialActiveBook.codex[0]?.id || '',
    lastSavedAt: new Date().toISOString(),
    ignoredProofIssueIds: persisted.ignoredProofIssueIds || [],
    aiSettings: {
      ...DEFAULT_AI_SETTINGS,
      ...(persisted.aiSettings || {}),
      roleRouting: {
        ...DEFAULT_AI_SETTINGS.roleRouting,
        ...((persisted.aiSettings || {}).roleRouting || {}),
      },
    },
    ecosystem: { ...DEFAULT_ECOSYSTEM, ...(persisted.ecosystem || {}) },
    editorPrefs: { ...DEFAULT_EDITOR_PREFS, ...(persisted.editorPrefs || {}), wordsWrittenToday: Number(persisted.writingActivity?.[localDayKey()]?.wordsAdded) || 0 },
    writingActivity: (persisted.writingActivity as Record<string, WritingActivityDay>) || {},
    toastQueue: [],

    setTheme: (theme) => {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      set((s) => {
        persistAppSnapshot({ ...s, theme });
        return { theme };
      });
    },
    toggleTheme: () => {
      const next = get().theme === 'light' ? 'dark' : 'light';
      get().setTheme(next);
    },
    setActiveNav: (activeNav) => set({ activeNav }),
    toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
    toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
    setActiveRole: (activeRole) => {
      set((s) => {
        persistAppSnapshot({ ...s, activeRole });
        return { activeRole };
      });
    },
    pushToast: (message, tone = 'info') => {
      const id = uid('toast');
      set((s) => ({ toastQueue: [...s.toastQueue.slice(-3), { id, message, tone }] }));
      setTimeout(() => get().dismissToast(id), 3600);
    },
    dismissToast: (id) => set((s) => ({ toastQueue: s.toastQueue.filter((t) => t.id !== id) })),

    selectBook: (bookId) => {
      const target = get().books.find((b) => b.id === bookId);
      if (!target) return;
      set((s) => {
        const next = {
          ...s,
          activeBookId: bookId,
          activeChapterId: target.chapters[0]?.id || '',
          activeCharacterId: target.characters[0]?.id || '',
          activeCodexId: target.codex[0]?.id || '',
        };
        persistAppSnapshot(next);
        return next;
      });
    },

    createBook: ({ title, subtitle, genre, targetTotalWords, authorName }) => {
      const chId = uid('ch');
      const bookId = uid('book');
      const baseBook = SEED_BOOKS[0];
      const newBook: BookProject = {
        id: bookId,
        title: title.trim() || 'Untitled Manuscript',
        subtitle: subtitle.trim(),
        genre: genre.trim() || 'Literary Fiction',
        targetTotalWords: targetTotalWords || 80000,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        activeFramework: 'save_the_cat',
        team: baseBook.team,
        characters: [],
        codex: [],
        chapters: [
          {
            id: chId,
            partTitle: 'Part I',
            number: 1,
            title: 'Opening Chapter',
            subtitle: '',
            timelineLabel: 'Day 1',
            targetWords: 3000,
            status: 'drafting',
            tensionScore: 4,
            synopsis: 'Begin establishing your protagonist’s ordinary world and inciting disruption.',
            notes: '',
            content: '',
            characterIds: [],
            codexIds: [],
            snapshots: [],
            updatedAt: new Date().toISOString(),
            assigneeId: baseBook.team[0].id,
          },
        ],
        storyBeats: createFrameworkBeats('save_the_cat', [chId]),
        plotThreads: [
          { id: uid('pt'), name: 'Main Plot', color: '#9a342d', type: 'main', description: 'Primary dramatic spine.', cells: {} },
        ],
        comments: [],
        suggestions: [],
        pipelineTasks: [
          {
            id: uid('tk'),
            title: `Draft outline for ${title}`,
            description: 'Establish Act I–III beat sheet in Story Architect.',
            stage: 'outline',
            priority: 'high',
            assigneeId: baseBook.team[0].id,
            chapterId: chId,
            dueDate: '2027-01-15',
            tags: ['kickoff'],
          },
        ],
        velocity: [{ date: 'Today', words: 0, goal: get().editorPrefs.dailyWordGoal }],
        aiHistory: [],
        metadata: {
          ...baseBook.metadata,
          title: title.trim() || 'Untitled Manuscript',
          subtitle: subtitle.trim(),
          authorName: authorName.trim() || 'Author',
          seriesName: '',
          seriesVolume: '',
          coverUrl: STUDIO_ASSETS.cover,
          isbn13: '',
          isbn10: '',
          asin: '',
          logline: '',
          backCoverBlurb: '',
          arcReviewers: [],
          checklist: baseBook.metadata.checklist.map((c) => ({ ...c, done: false })),
        },
      };
      set((s) => {
        const next = {
          ...s,
          books: [...s.books, newBook],
          activeBookId: bookId,
          activeChapterId: chId,
          activeCharacterId: '',
          activeCodexId: '',
          activeNav: 'manuscript' as NavModule,
        };
        persistAppSnapshot(next);
        return next;
      });
      get().pushToast(`Created "${newBook.title}"`, 'success');
    },

    updateBook: (bookId, patch) => {
      set((s) => {
        const nextBooks = s.books.map((b) => {
          if (b.id !== bookId) return b;
          const nextTitle = patch.title !== undefined ? patch.title : b.title;
          const nextSubtitle = patch.subtitle !== undefined ? patch.subtitle : b.subtitle;
          return {
            ...b,
            ...patch,
            title: nextTitle,
            subtitle: nextSubtitle,
            updatedAt: new Date().toISOString(),
            metadata: {
              ...b.metadata,
              ...(patch.metadata || {}),
              title: patch.metadata?.title !== undefined ? patch.metadata.title : nextTitle,
              subtitle: patch.metadata?.subtitle !== undefined ? patch.metadata.subtitle : nextSubtitle,
            },
          };
        });
        const next = { ...s, books: nextBooks, lastSavedAt: new Date().toISOString() };
        persistAppSnapshot(next);
        return next;
      });
    },

    duplicateBook: (bookId) => {
      const source = get().books.find((b) => b.id === bookId);
      if (!source) return;
      const now = new Date().toISOString();
      const cloned: BookProject = hydrateBook({
        ...JSON.parse(JSON.stringify(source)),
        id: uid('book'),
        title: `${source.title} (Copy)`,
        createdAt: now,
        updatedAt: now,
        metadata: {
          ...source.metadata,
          title: `${source.title} (Copy)`,
          isbn13: '',
          isbn10: '',
          asin: '',
        },
      });
      set((s) => {
        const next = {
          ...s,
          books: [...s.books, cloned],
          activeBookId: cloned.id,
          activeChapterId: cloned.chapters[0]?.id || '',
          activeSceneId: cloned.chapters[0]?.scenes?.[0]?.id || '',
          activeCharacterId: cloned.characters[0]?.id || '',
          activeCodexId: cloned.codex[0]?.id || '',
          lastSavedAt: now,
        };
        persistAppSnapshot(next);
        return next;
      });
      get().pushToast(`Duplicated "${source.title}".`, 'success');
    },

    deleteBook: (bookId) => {
      const currentBooks = get().books;
      if (currentBooks.length <= 1) {
        get().pushToast('Keep at least one book portfolio in your workspace.', 'warning');
        return;
      }
      const removed = currentBooks.find((b) => b.id === bookId);
      const remaining = currentBooks.filter((b) => b.id !== bookId);
      const nextActive = get().activeBookId === bookId ? remaining[0] : remaining.find((b) => b.id === get().activeBookId) || remaining[0];
      set((s) => {
        const next = {
          ...s,
          books: remaining,
          deletedBookTombstones: { ...s.deletedBookTombstones, [bookId]: new Date().toISOString() },
          activeBookId: nextActive.id,
          activeChapterId: nextActive.chapters[0]?.id || '',
          activeSceneId: nextActive.chapters[0]?.scenes?.[0]?.id || '',
          activeCharacterId: nextActive.characters[0]?.id || '',
          activeCodexId: nextActive.codex[0]?.id || '',
          lastSavedAt: new Date().toISOString(),
        };
        persistAppSnapshot(next);
        return next;
      });
      get().pushToast(`Deleted "${removed?.title || 'portfolio'}".`, 'info');
    },

    importBookJson: (book) => {
      if (!book || !book.id || !Array.isArray(book.chapters)) {
        get().pushToast('Invalid FOLIO backup JSON file.', 'error');
        return;
      }
      const imported = hydrateBook({ ...book, id: uid('book') });
      set((s) => {
        const next = {
          ...s,
          books: [...s.books, imported],
          activeBookId: imported.id,
          activeChapterId: imported.chapters[0]?.id || '',
          activeSceneId: imported.chapters[0]?.scenes?.[0]?.id || '',
          activeCharacterId: imported.characters[0]?.id || '',
          activeCodexId: imported.codex[0]?.id || '',
        };
        persistAppSnapshot(next);
        return next;
      });
      get().pushToast(`Imported "${imported.title}"`, 'success');
    },

    importChapters: (drafts, mode) => {
      if (!drafts.length) return;
      const now = new Date().toISOString();
      let focusChapterId = '';
      let focusSceneId = '';
      updateActiveBook((b) => {
        if (mode === 'replace_active') {
          const activeId = get().activeChapterId || b.chapters[0]?.id;
          const combinedContent = drafts.length === 1 ? drafts[0].content : drafts.map((d) => `<h2>${d.title}</h2>\n${d.content}`).join('\n<hr />\n');
          const chapters = b.chapters.map((ch) => {
            if (ch.id !== activeId) return ch;
            const scId = ch.scenes?.[0]?.id || uid('scn');
            focusChapterId = ch.id;
            focusSceneId = scId;
            const snap = {
              id: uid('snap'),
              timestamp: now,
              label: 'Pre-import backup',
              authorId: b.team[0]?.id || 'author',
              wordCount: countWords(ch.content),
              content: ch.content,
            };
            return {
              ...ch,
              content: combinedContent,
              updatedAt: now,
              snapshots: [snap, ...(ch.snapshots || [])].slice(0, 12),
              scenes: [
                {
                  id: scId,
                  title: drafts[0].title || ch.scenes?.[0]?.title || 'Imported Scene',
                  summary: '',
                  content: combinedContent,
                  status: ch.status,
                  timelineLabel: ch.timelineLabel,
                  targetWords: Math.max(ch.targetWords, countWords(combinedContent)),
                  labelColor: ch.labelColor || SCENE_LABEL_COLORS[0].id,
                  tensionScore: ch.tensionScore,
                  notes: '',
                  characterIds: ch.characterIds,
                  codexIds: ch.codexIds,
                  updatedAt: now,
                },
              ],
            };
          });
          return { ...b, chapters };
        }
        const startNum = b.chapters.length + 1;
        const added: Chapter[] = drafts.map((d, idx) => {
          const chId = uid('ch');
          const scId = uid('scn');
          const color = SCENE_LABEL_COLORS[(startNum + idx - 1) % SCENE_LABEL_COLORS.length].id;
          if (idx === 0) {
            focusChapterId = chId;
            focusSceneId = scId;
          }
          const wc = d.wordCount || countWords(d.content);
          return {
            id: chId,
            partTitle: d.partTitle || b.chapters[b.chapters.length - 1]?.partTitle || 'Imported Draft',
            number: startNum + idx,
            title: d.title || `Imported Chapter ${startNum + idx}`,
            timelineLabel: 'Imported',
            targetWords: Math.max(1500, Math.round(wc / 500) * 500 || 2500),
            status: 'drafting',
            tensionScore: 5,
            synopsis: '',
            notes: '',
            content: d.content,
            labelColor: color,
            scenes: [
              {
                id: scId,
                title: 'Scene 1',
                summary: '',
                content: d.content,
                status: 'drafting',
                timelineLabel: 'Imported',
                targetWords: Math.max(1000, wc),
                labelColor: color,
                tensionScore: 5,
                notes: '',
                characterIds: [],
                codexIds: [],
                updatedAt: now,
              },
            ],
            characterIds: [],
            codexIds: [],
            snapshots: [],
            updatedAt: now,
            assigneeId: b.team[0]?.id,
          };
        });
        return { ...b, chapters: [...b.chapters, ...added] };
      });
      if (focusChapterId) set({ activeChapterId: focusChapterId, activeSceneId: focusSceneId });
      get().pushToast(
        mode === 'replace_active'
          ? 'Replaced active chapter (previous version saved as snapshot).'
          : `Imported ${drafts.length} chapter${drafts.length === 1 ? '' : 's'} into binder.`,
        'success'
      );
    },

    importCharacters: (items) => {
      if (!items.length) return;
      const stamped = items.map((c) => ({ ...c, id: uid('char') }));
      updateActiveBook((b) => ({ ...b, characters: [...b.characters, ...stamped] }));
      set({ activeCharacterId: stamped[0].id });
      get().pushToast(`Imported ${stamped.length} character${stamped.length === 1 ? '' : 's'} into Cast Bible.`, 'success');
    },

    importCodexEntries: (items) => {
      if (!items.length) return;
      const stamped = items.map((e) => ({ ...e, id: uid('cx') }));
      updateActiveBook((b) => ({ ...b, codex: [...b.codex, ...stamped] }));
      set({ activeCodexId: stamped[0].id });
      get().pushToast(`Imported ${stamped.length} codex entr${stamped.length === 1 ? 'y' : 'ies'}.`, 'success');
    },

    addOutsourcedItems: (items) => {
      if (!items.length) return;
      updateActiveBook((b) => ({ ...b, outsourcedItems: [...(b.outsourcedItems || []), ...items] }));
      get().pushToast(`${items.length} outsourced item${items.length === 1 ? '' : 's'} added to the review queue.`, 'success');
    },

    updateOutsourcedItem: (id, patch) => {
      updateActiveBook((b) => ({
        ...b,
        outsourcedItems: (b.outsourcedItems || []).map((it) => (it.id === id ? { ...it, ...patch } : it)),
      }));
    },

    importPipelineTasks: (items) => {
      if (!items.length) return;
      const stamped = items.map((t) => ({ ...t, id: uid('tk') }));
      updateActiveBook((b) => ({ ...b, pipelineTasks: [...stamped, ...b.pipelineTasks] }));
      get().pushToast(`Imported ${stamped.length} task${stamped.length === 1 ? '' : 's'} to Production Board.`, 'success');
    },

    importArcReviewers: (items) => {
      if (!items.length) return;
      const stamped = items.map((r) => ({ ...r, id: uid('arc') }));
      updateActiveBook((b) => ({
        ...b,
        metadata: {
          ...b.metadata,
          arcReviewers: [...b.metadata.arcReviewers, ...stamped],
        },
      }));
      get().pushToast(`Imported ${stamped.length} ARC reviewer${stamped.length === 1 ? '' : 's'}.`, 'success');
    },

    importBeats: (items) => {
      if (!items.length) return;
      updateActiveBook((b) => {
        const offset = b.storyBeats.length;
        const stamped: StoryBeat[] = items.map((beat, idx) => ({
          ...beat,
          id: uid('beat'),
          framework: beat.framework || b.activeFramework,
          order: offset + idx + 1,
        }));
        return { ...b, storyBeats: [...b.storyBeats, ...stamped] };
      });
      get().pushToast(`Imported ${items.length} story beat${items.length === 1 ? '' : 's'} into Architect.`, 'success');
    },

    resetDemoData: () => {
      localStorage.removeItem(STORAGE_KEY);
      const books = SEED_BOOKS.map(hydrateBook);
      const book = books[0];
      set({
        books,
        deletedBookTombstones: {},
        activeBookId: SEED_BOOK_ID,
        activeChapterId: book.chapters[0].id,
        activeSceneId: book.chapters[0].scenes?.[0]?.id || '',
        activeCharacterId: book.characters[0].id,
        activeCodexId: book.codex[0].id,
        ignoredProofIssueIds: [],
        aiSettings: DEFAULT_AI_SETTINGS,
        ecosystem: DEFAULT_ECOSYSTEM,
        editorPrefs: DEFAULT_EDITOR_PREFS,
      });
      get().pushToast('Demo studio data restored.', 'info');
    },

    selectChapter: (chapterId) => {
      const book = get().books.find((b) => b.id === get().activeBookId);
      const ch = book?.chapters.find((c) => c.id === chapterId);
      set({ activeChapterId: chapterId, activeSceneId: ch?.scenes?.[0]?.id || '' });
    },

    selectScene: (chapterId, sceneId) => {
      set({ activeChapterId: chapterId, activeSceneId: sceneId });
    },

    createChapter: (partTitle) => {
      const chId = uid('ch');
      const scId = uid('sc');
      updateActiveBook((b) => {
        const num = b.chapters.length + 1;
        const lastPart = partTitle || b.chapters[b.chapters.length - 1]?.partTitle || 'Part I';
        const color = SCENE_LABEL_COLORS[(num - 1) % SCENE_LABEL_COLORS.length].id;
        const ch: Chapter = {
          id: chId,
          partTitle: lastPart,
          number: num,
          title: `Untitled Chapter ${num}`,
          timelineLabel: 'Unscheduled',
          targetWords: 3200,
          status: 'drafting',
          tensionScore: 5,
          synopsis: '',
          notes: '',
          content: '',
          labelColor: color,
          scenes: [
            {
              id: scId,
              title: 'Opening Scene',
              summary: '',
              content: '',
              status: 'drafting',
              timelineLabel: 'Unscheduled',
              targetWords: 1600,
              labelColor: color,
              tensionScore: 5,
              notes: '',
              characterIds: [],
              codexIds: [],
              updatedAt: new Date().toISOString(),
            },
          ],
          characterIds: [],
          codexIds: [],
          snapshots: [],
          updatedAt: new Date().toISOString(),
          assigneeId: b.team[0]?.id,
        };
        return { ...b, chapters: [...b.chapters, ch] };
      });
      set({ activeChapterId: chId, activeSceneId: scId });
      get().pushToast('New chapter added to binder.', 'success');
    },

    updateChapter: (chapterId, patch) => {
      const book = get().books.find((b) => b.id === get().activeBookId);
      const prev = book?.chapters.find((c) => c.id === chapterId);
      const contentChanged = Boolean(prev && typeof patch.content === 'string' && patch.content !== prev.content);
      const delta = contentChanged ? countWords(patch.content!) - countWords(prev!.content) : 0;
      updateActiveBook((b) => ({
        ...b,
        chapters: b.chapters.map((c) => {
          if (c.id !== chapterId) return c;
          const updated: Chapter = { ...c, ...patch, updatedAt: new Date().toISOString() };
          if (typeof patch.content === 'string' && patch.scenes === undefined) {
            updated.scenes = syncScenesWithChapterContent(c, patch.content);
          } else if (patch.scenes && patch.content === undefined) {
            updated.content = joinScenesToContent(patch.scenes);
          }
          return updated;
        }),
      }));
      if (contentChanged) get().recordWritingActivity(delta, book?.id || '');
    },

    deleteChapter: (chapterId) => {
      updateActiveBook((b) => {
        if (b.chapters.length <= 1) return b;
        const remaining = b.chapters.filter((c) => c.id !== chapterId).map((c, idx) => ({ ...c, number: idx + 1 }));
        return { ...b, chapters: remaining };
      });
      const activeBook = get().books.find((b) => b.id === get().activeBookId);
      if (get().activeChapterId === chapterId && activeBook?.chapters[0]) {
        set({ activeChapterId: activeBook.chapters[0].id });
      }
      get().pushToast('Chapter removed.', 'info');
    },

    moveChapter: (chapterId, direction) => {
      updateActiveBook((b) => {
        const idx = b.chapters.findIndex((c) => c.id === chapterId);
        if (idx === -1) return b;
        const swap = direction === 'up' ? idx - 1 : idx + 1;
        if (swap < 0 || swap >= b.chapters.length) return b;
        const copy = [...b.chapters];
        [copy[idx], copy[swap]] = [copy[swap], copy[idx]];
        return { ...b, chapters: copy.map((c, i) => ({ ...c, number: i + 1 })) };
      });
    },

    reorderChapter: (fromChapterId, toChapterId) => {
      if (fromChapterId === toChapterId) return;
      updateActiveBook((b) => {
        const fromIdx = b.chapters.findIndex((c) => c.id === fromChapterId);
        const toIdx = b.chapters.findIndex((c) => c.id === toChapterId);
        if (fromIdx === -1 || toIdx === -1) return b;
        const copy = [...b.chapters];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        return { ...b, chapters: copy.map((c, i) => ({ ...c, number: i + 1 })) };
      });
      get().pushToast('Chapters reordered.', 'info');
    },

    createScene: (chapterId, title) => {
      const scId = uid('sc');
      updateActiveBook((b) => ({
        ...b,
        chapters: b.chapters.map((c) => {
          if (c.id !== chapterId) return c;
          const existing = c.scenes || [];
          const nextNum = existing.length + 1;
          const newScene: Scene = {
            id: scId,
            title: title?.trim() || `Scene ${nextNum}`,
            summary: '',
            content: '',
            status: c.status,
            povCharacterId: c.povCharacterId,
            timelineLabel: c.timelineLabel,
            targetWords: 1200,
            labelColor: c.labelColor || SCENE_LABEL_COLORS[(nextNum - 1) % SCENE_LABEL_COLORS.length].id,
            tensionScore: c.tensionScore,
            notes: '',
            characterIds: [...c.characterIds],
            codexIds: [...c.codexIds],
            updatedAt: new Date().toISOString(),
          };
          const scenes = [...existing, newScene];
          return { ...c, scenes, content: joinScenesToContent(scenes), updatedAt: new Date().toISOString() };
        }),
      }));
      set({ activeChapterId: chapterId, activeSceneId: scId });
      get().pushToast('Scene added to chapter.', 'success');
    },

    updateScene: (chapterId, sceneId, patch) => {
      const book = get().books.find((b) => b.id === get().activeBookId);
      const ch = book?.chapters.find((c) => c.id === chapterId);
      const prevScene = ch?.scenes?.find((s) => s.id === sceneId);
      const contentChanged = Boolean(prevScene && typeof patch.content === 'string' && patch.content !== prevScene.content);
      const delta = contentChanged ? countWords(patch.content!) - countWords(prevScene!.content) : 0;
      updateActiveBook((b) => ({
        ...b,
        chapters: b.chapters.map((c) => {
          if (c.id !== chapterId) return c;
          const scenes = (c.scenes || []).map((s) =>
            s.id === sceneId ? { ...s, ...patch, updatedAt: new Date().toISOString() } : s
          );
          return { ...c, scenes, content: joinScenesToContent(scenes), updatedAt: new Date().toISOString() };
        }),
      }));
      if (contentChanged) get().recordWritingActivity(delta, book?.id || '');
    },

    deleteScene: (chapterId, sceneId) => {
      let nextSceneId = '';
      updateActiveBook((b) => ({
        ...b,
        chapters: b.chapters.map((c) => {
          if (c.id !== chapterId) return c;
          const existing = c.scenes || [];
          if (existing.length <= 1) return c;
          const scenes = existing.filter((s) => s.id !== sceneId);
          nextSceneId = scenes[0]?.id || '';
          return { ...c, scenes, content: joinScenesToContent(scenes), updatedAt: new Date().toISOString() };
        }),
      }));
      if (get().activeSceneId === sceneId && nextSceneId) {
        set({ activeSceneId: nextSceneId });
      }
      get().pushToast('Scene removed from chapter.', 'info');
    },

    moveScene: (fromChapterId, sceneId, toChapterId, toIndex) => {
      updateActiveBook((b) => {
        const srcCh = b.chapters.find((c) => c.id === fromChapterId);
        const moving = srcCh?.scenes?.find((s) => s.id === sceneId);
        if (!srcCh || !moving) return b;
        // Prevent emptying the last scene from a chapter during cross-chapter move
        if (fromChapterId !== toChapterId && (srcCh.scenes?.length || 0) <= 1) {
          return b;
        }
        const chapters = b.chapters.map((c) => {
          if (fromChapterId === toChapterId && c.id === fromChapterId) {
            const list = [...(c.scenes || [])];
            const oldIdx = list.findIndex((s) => s.id === sceneId);
            if (oldIdx === -1) return c;
            const [item] = list.splice(oldIdx, 1);
            const clamped = Math.max(0, Math.min(list.length, toIndex > oldIdx ? toIndex - 1 : toIndex));
            list.splice(clamped, 0, item);
            return { ...c, scenes: list, content: joinScenesToContent(list), updatedAt: new Date().toISOString() };
          }
          if (c.id === fromChapterId) {
            const list = (c.scenes || []).filter((s) => s.id !== sceneId);
            return { ...c, scenes: list, content: joinScenesToContent(list), updatedAt: new Date().toISOString() };
          }
          if (c.id === toChapterId) {
            const list = [...(c.scenes || [])];
            const clamped = Math.max(0, Math.min(list.length, toIndex));
            list.splice(clamped, 0, { ...moving, updatedAt: new Date().toISOString() });
            return { ...c, scenes: list, content: joinScenesToContent(list), updatedAt: new Date().toISOString() };
          }
          return c;
        });
        return { ...b, chapters };
      });
      set({ activeChapterId: toChapterId, activeSceneId: sceneId });
      get().pushToast('Scene moved.', 'info');
    },

    createSnapshot: (chapterId, label) => {
      const role = get().activeRole;
      updateActiveBook((b) => {
        const author = b.team.find((t) => t.role === role) || b.team[0];
        return {
          ...b,
          chapters: b.chapters.map((c) => {
            if (c.id !== chapterId) return c;
            const snap = {
              id: uid('snap'),
              timestamp: new Date().toISOString(),
              label: label || `Snapshot ${c.snapshots.length + 1}`,
              authorId: author?.id || 'tm-author',
              content: c.content,
              wordCount: countWords(c.content),
            };
            return { ...c, snapshots: [snap, ...c.snapshots] };
          }),
        };
      });
      get().pushToast('Version snapshot saved.', 'success');
    },

    restoreSnapshot: (chapterId, snapshotId) => {
      updateActiveBook((b) => ({
        ...b,
        chapters: b.chapters.map((c) => {
          if (c.id !== chapterId) return c;
          const snap = c.snapshots.find((s) => s.id === snapshotId);
          if (!snap) return c;
          const scenes = c.scenes && c.scenes.length > 0
            ? [{ ...c.scenes[0], content: snap.content, updatedAt: new Date().toISOString() }]
            : c.scenes;
          return { ...c, content: snap.content, scenes, updatedAt: new Date().toISOString() };
        }),
      }));
      get().pushToast('Snapshot restored into manuscript.', 'success');
    },

    deleteSnapshot: (chapterId, snapshotId) => {
      updateActiveBook((b) => ({
        ...b,
        chapters: b.chapters.map((c) =>
          c.id === chapterId ? { ...c, snapshots: c.snapshots.filter((s) => s.id !== snapshotId) } : c
        ),
      }));
      get().pushToast('Snapshot removed.', 'info');
    },

    selectCharacter: (characterId) => set({ activeCharacterId: characterId }),

    createCharacter: (name, role = 'supporting') => {
      const id = uid('char');
      const newChar: Character = {
        id,
        name: name.trim() || 'New Character',
        aliases: [],
        role,
        tagline: 'Add a one-line dramatic hook for this character.',
        age: '',
        occupation: '',
        origin: '',
        status: 'alive',
        portraitUrl: '',
        accentColor: '#9a342d',
        palette: ['#2B3A42', '#7E5A3C', '#C9A25B', '#D9CBB5', '#9A342D'],
        visualSpecs: {
          heightBuild: '',
          hair: '',
          eyes: '',
          distinguishingMarks: '',
          wardrobeSignature: '',
          silhouetteNotes: '',
          artStylePrompt: 'Fine-art editorial oil portrait, warm chiaroscuro studio lighting',
          aiImagePrompt: `Oil painting character portrait of ${name || 'a literary character'}, atmospheric twilight rim lighting, textured canvas brushwork, no text, no watermark`,
        },
        visualReferences: [],
        psychology: {
          archetype: '',
          mbti: '',
          enneagram: '',
          coreDesire: '',
          coreFear: '',
          ghostWound: '',
          misbeliefLie: '',
          truthNeeded: '',
          arcType: 'positive',
          arcSummary: '',
          moralAlignment: '',
        },
        voice: {
          speechPattern: '',
          vocabularyLevel: '',
          verbalTics: '',
          sampleLine: '',
        },
        relationships: [],
        bio: '',
        notes: '',
      };
      updateActiveBook((b) => ({ ...b, characters: [...b.characters, newChar] }));
      set({ activeCharacterId: id });
      get().pushToast(`Created dossier for ${newChar.name}.`, 'success');
    },

    updateCharacter: (characterId, patch) => {
      updateActiveBook((b) => ({
        ...b,
        characters: b.characters.map((c) => (c.id === characterId ? { ...c, ...patch } : c)),
      }));
    },

    deleteCharacter: (characterId) => {
      updateActiveBook((b) => ({
        ...b,
        characters: b.characters
          .filter((c) => c.id !== characterId)
          .map((c) => ({
            ...c,
            relationships: (c.relationships || []).filter((r) => r.targetId !== characterId),
          })),
        chapters: b.chapters.map((ch) => ({
          ...ch,
          povCharacterId: ch.povCharacterId === characterId ? undefined : ch.povCharacterId,
          characterIds: (ch.characterIds || []).filter((id) => id !== characterId),
          scenes: ch.scenes?.map((sc) => ({
            ...sc,
            povCharacterId: sc.povCharacterId === characterId ? undefined : sc.povCharacterId,
            characterIds: (sc.characterIds || []).filter((id) => id !== characterId),
          })),
        })),
        timelineEvents: b.timelineEvents?.map((ev) => ({
          ...ev,
          characterIds: (ev.characterIds || []).filter((id) => id !== characterId),
        })),
      }));
      const activeBook = get().books.find((b) => b.id === get().activeBookId);
      set({ activeCharacterId: activeBook?.characters[0]?.id || '' });
      get().pushToast('Character dossier deleted and references cleaned up.', 'info');
    },

    selectCodex: (codexId) => set({ activeCodexId: codexId }),

    createCodexEntry: (entry) => {
      const id = uid('cx');
      updateActiveBook((b) => ({ ...b, codex: [...b.codex, { ...entry, id }] }));
      set({ activeCodexId: id });
      get().pushToast(`Added "${entry.name}" to World Codex.`, 'success');
    },

    updateCodexEntry: (codexId, patch) => {
      updateActiveBook((b) => ({
        ...b,
        codex: b.codex.map((c) => (c.id === codexId ? { ...c, ...patch } : c)),
      }));
    },

    deleteCodexEntry: (codexId) => {
      updateActiveBook((b) => ({ ...b, codex: b.codex.filter((c) => c.id !== codexId) }));
      const activeBook = get().books.find((b) => b.id === get().activeBookId);
      set({ activeCodexId: activeBook?.codex[0]?.id || '' });
      get().pushToast('Codex entry deleted.', 'info');
    },

    setStoryFramework: (framework) => {
      updateActiveBook((b) => ({
        ...b,
        activeFramework: framework,
        storyBeats: createFrameworkBeats(framework, b.chapters.map((c) => c.id)),
      }));
      get().pushToast('Switched story beat framework.', 'info');
    },

    toggleBeatComplete: (beatId) => {
      updateActiveBook((b) => ({
        ...b,
        storyBeats: b.storyBeats.map((beat) =>
          beat.id === beatId ? { ...beat, completed: !beat.completed } : beat
        ),
      }));
    },

    updateBeat: (beatId, patch) => {
      updateActiveBook((b) => ({
        ...b,
        storyBeats: b.storyBeats.map((beat) => (beat.id === beatId ? { ...beat, ...patch } : beat)),
      }));
    },

    addBeat: (act, label, description, targetPercent) => {
      updateActiveBook((b) => ({
        ...b,
        storyBeats: [
          ...b.storyBeats,
          {
            id: uid('beat'),
            framework: b.activeFramework,
            order: b.storyBeats.length + 1,
            act,
            label,
            description,
            targetPercent,
            completed: false,
          },
        ],
      }));
      get().pushToast('Story beat added.', 'success');
    },

    updatePlotCell: (threadId, chapterId, value) => {
      updateActiveBook((b) => ({
        ...b,
        plotThreads: b.plotThreads.map((t) =>
          t.id === threadId ? { ...t, cells: { ...t.cells, [chapterId]: value } } : t
        ),
      }));
    },

    addPlotThread: (name, type, color) => {
      updateActiveBook((b) => ({
        ...b,
        plotThreads: [...b.plotThreads, { id: uid('pt'), name, type, color, description: '', cells: {} }],
      }));
      get().pushToast(`Plot thread "${name}" added.`, 'success');
    },

    addTimelineEvent: (event) => {
      updateActiveBook((b) => ({
        ...b,
        timelineEvents: [...(b.timelineEvents || []), { ...event, id: uid('tle') }],
      }));
      get().pushToast('Timeline event pinned.', 'success');
    },

    updateTimelineEvent: (eventId, patch) => {
      updateActiveBook((b) => ({
        ...b,
        timelineEvents: (b.timelineEvents || []).map((e) => (e.id === eventId ? { ...e, ...patch } : e)),
      }));
    },

    deleteTimelineEvent: (eventId) => {
      updateActiveBook((b) => ({
        ...b,
        timelineEvents: (b.timelineEvents || []).filter((e) => e.id !== eventId),
      }));
      get().pushToast('Timeline event removed.', 'info');
    },

    addComment: (comment) => {
      updateActiveBook((b) => ({
        ...b,
        comments: [
          { ...comment, id: uid('cm'), createdAt: new Date().toISOString(), status: 'open', replies: [] },
          ...b.comments,
        ],
      }));
      get().pushToast('Editorial comment posted.', 'success');
    },

    replyToComment: (commentId, body) => {
      const role = get().activeRole;
      updateActiveBook((b) => {
        const author = b.team.find((t) => t.role === role) || b.team[0];
        return {
          ...b,
          comments: b.comments.map((cm) =>
            cm.id === commentId
              ? {
                  ...cm,
                  replies: [
                    ...cm.replies,
                    { id: uid('rp'), authorId: author?.id || 'tm-author', body, createdAt: new Date().toISOString() },
                  ],
                }
              : cm
          ),
        };
      });
    },

    toggleCommentStatus: (commentId) => {
      updateActiveBook((b) => ({
        ...b,
        comments: b.comments.map((cm) =>
          cm.id === commentId ? { ...cm, status: cm.status === 'open' ? 'resolved' : 'open' } : cm
        ),
      }));
    },

    deleteComment: (commentId) => {
      updateActiveBook((b) => ({ ...b, comments: b.comments.filter((cm) => cm.id !== commentId) }));
    },

    addSuggestion: (suggestion) => {
      updateActiveBook((b) => ({
        ...b,
        suggestions: [
          { ...suggestion, id: uid('sg'), createdAt: new Date().toISOString(), status: 'pending' },
          ...b.suggestions,
        ],
      }));
      get().pushToast('Tracked suggestion added.', 'success');
    },

    resolveSuggestion: (suggestionId, action) => {
      updateActiveBook((b) => {
        const target = b.suggestions.find((s) => s.id === suggestionId);
        let chapters = b.chapters;
        if (target && action === 'accepted') {
          chapters = b.chapters.map((c) => {
            if (c.id !== target.chapterId) return c;
            if (c.content.includes(target.originalText)) {
              const patched = replaceTextInChapter(c, target.originalText, target.suggestedText);
              return { ...c, ...patched, updatedAt: new Date().toISOString() };
            }
            return c;
          });
        }
        return {
          ...b,
          chapters,
          suggestions: b.suggestions.map((s) => (s.id === suggestionId ? { ...s, status: action } : s)),
        };
      });
      get().pushToast(
        action === 'accepted' ? 'Suggestion accepted & applied to manuscript.' : 'Suggestion rejected.',
        action === 'accepted' ? 'success' : 'info'
      );
    },

    addPipelineTask: (task) => {
      updateActiveBook((b) => ({ ...b, pipelineTasks: [{ ...task, id: uid('tk') }, ...b.pipelineTasks] }));
      get().pushToast('Task added to production pipeline.', 'success');
    },

    updatePipelineTask: (taskId, patch) => {
      updateActiveBook((b) => ({
        ...b,
        pipelineTasks: b.pipelineTasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
      }));
    },

    deletePipelineTask: (taskId) => {
      updateActiveBook((b) => ({ ...b, pipelineTasks: b.pipelineTasks.filter((t) => t.id !== taskId) }));
    },

    updateMetadata: (patch) => {
      updateActiveBook((b) => ({
        ...b,
        title: patch.title !== undefined ? patch.title : b.title,
        subtitle: patch.subtitle !== undefined ? patch.subtitle : b.subtitle,
        metadata: { ...b.metadata, ...patch },
      }));
    },

    toggleChecklistItem: (itemId) => {
      updateActiveBook((b) => ({
        ...b,
        metadata: {
          ...b.metadata,
          checklist: b.metadata.checklist.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)),
        },
      }));
    },

    addChecklistItem: (item) => {
      updateActiveBook((b) => ({
        ...b,
        metadata: {
          ...b.metadata,
          checklist: [...b.metadata.checklist, { ...item, id: uid('chk') }],
        },
      }));
    },

    addArcReviewer: (reviewer) => {
      updateActiveBook((b) => ({
        ...b,
        metadata: {
          ...b.metadata,
          arcReviewers: [...b.metadata.arcReviewers, { ...reviewer, id: uid('arc') }],
        },
      }));
      get().pushToast('ARC reviewer added.', 'success');
    },

    updateArcReviewer: (id, patch) => {
      updateActiveBook((b) => ({
        ...b,
        metadata: {
          ...b.metadata,
          arcReviewers: b.metadata.arcReviewers.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        },
      }));
    },

    deleteArcReviewer: (id) => {
      updateActiveBook((b) => ({
        ...b,
        metadata: { ...b.metadata, arcReviewers: b.metadata.arcReviewers.filter((r) => r.id !== id) },
      }));
    },

    ignoreProofIssue: (issueId) => {
      set((s) => {
        const next = { ...s, ignoredProofIssueIds: [...s.ignoredProofIssueIds, issueId] };
        persistAppSnapshot(next);
        return { ignoredProofIssueIds: next.ignoredProofIssueIds };
      });
    },

    clearIgnoredProofIssues: () => {
      set((s) => {
        const next = { ...s, ignoredProofIssueIds: [] };
        persistAppSnapshot(next);
        return { ignoredProofIssueIds: [] };
      });
    },

    addAIRun: (run) => {
      const id = uid('ai');
      updateActiveBook((b) => ({
        ...b,
        aiHistory: [{ ...run, id, timestamp: new Date().toISOString() }, ...b.aiHistory],
      }));
      return id;
    },

    updateAISettings: (patch) => {
      set((s) => {
        const aiSettings = { ...s.aiSettings, ...patch };
        persistAppSnapshot({ ...s, aiSettings });
        return { aiSettings };
      });
    },

    updateRoleRouting: (role, provider) => {
      set((s) => {
        const aiSettings = { ...s.aiSettings, roleRouting: { ...s.aiSettings.roleRouting, [role]: provider } };
        persistAppSnapshot({ ...s, aiSettings });
        return { aiSettings };
      });
    },

    updateEcosystem: (patch) => {
      set((s) => {
        const ecosystem = { ...s.ecosystem, ...patch };
        persistAppSnapshot({ ...s, ecosystem });
        return { ecosystem };
      });
    },

    updateEditorPrefs: (patch) => {
      set((s) => {
        const editorPrefs = { ...s.editorPrefs, ...patch, wordsWrittenToday: Number(s.writingActivity[localDayKey()]?.wordsAdded) || 0 };
        persistAppSnapshot({ ...s, editorPrefs });
        return { editorPrefs };
      });
    },

    recordWritingActivity: (wordDelta, bookId) => {
      // The bundled Glass Meridian starter is demo material, not an author's personal writing signal.
      if (!bookId || bookId === SEED_BOOK_ID) return;
      const today = localDayKey();
      set((s) => {
        const existing = s.writingActivity[today] || { wordsAdded: 0, wordsRemoved: 0, edits: 0 };
        const entry: WritingActivityDay = {
          wordsAdded: existing.wordsAdded + Math.max(0, wordDelta),
          wordsRemoved: existing.wordsRemoved + Math.max(0, -wordDelta),
          edits: existing.edits + 1,
        };
        const writingActivity = { ...s.writingActivity, [today]: entry };
        // Keep a rolling 90-day activity window; do not retain stale demo chart points.
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - 90);
        const cutoffKey = localDayKey(cutoff);
        Object.keys(writingActivity).forEach((day) => { if (day < cutoffKey) delete writingActivity[day]; });
        const editorPrefs = { ...s.editorPrefs, wordsWrittenToday: entry.wordsAdded };
        const next = { ...s, writingActivity, editorPrefs };
        persistAppSnapshot(next);
        return { writingActivity, editorPrefs };
      });
    },

    resetSessionGoal: () => {
      set((s) => {
        const editorPrefs = {
          ...s.editorPrefs,
          wordsWrittenToday: Number(s.writingActivity[localDayKey()]?.wordsAdded) || 0,
          sessionStartedAt: new Date().toISOString(),
        };
        persistAppSnapshot({ ...s, editorPrefs });
        return { editorPrefs };
      });
      get().pushToast('Session baseline reset; daily analytics history is retained.', 'info');
    },
  };
});

export type PersistedAppSnapshot = Pick<
  AppState,
  | 'theme'
  | 'activeRole'
  | 'books'
  | 'deletedBookTombstones'
  | 'activeBookId'
  | 'activeChapterId'
  | 'activeSceneId'
  | 'activeCharacterId'
  | 'activeCodexId'
  | 'ignoredProofIssueIds'
  | 'aiSettings'
  | 'ecosystem'
  | 'editorPrefs'
  | 'writingActivity'
>;

export function getAppDataSnapshot(): PersistedAppSnapshot {
  const state = useAppStore.getState();
  return {
    theme: state.theme,
    activeRole: state.activeRole,
    books: state.books,
    deletedBookTombstones: state.deletedBookTombstones,
    activeBookId: state.activeBookId,
    activeChapterId: state.activeChapterId,
    activeSceneId: state.activeSceneId,
    activeCharacterId: state.activeCharacterId,
    activeCodexId: state.activeCodexId,
    ignoredProofIssueIds: state.ignoredProofIssueIds,
    aiSettings: {
      ...state.aiSettings,
      openaiKey: '',
      anthropicKey: '',
      geminiKey: '',
    },
    ecosystem: {
      ...state.ecosystem,
      linearApiKey: '',
    },
    editorPrefs: state.editorPrefs,
    writingActivity: state.writingActivity,
  };
}

export function hasSavedLocalAppData(): boolean {
  try {
    return Boolean(localStorage.getItem(APP_STORAGE_KEY));
  } catch {
    return false;
  }
}

/** Apply a cloud snapshot without syncing local device secrets between accounts/devices. */
export function applySyncedAppSnapshot(snapshot: Partial<PersistedAppSnapshot>): void {
  const current = useAppStore.getState();
  const books = Array.isArray(snapshot.books) ? snapshot.books.map(hydrateBook) : current.books;
  const activeBookId = books.some((book) => book.id === snapshot.activeBookId)
    ? snapshot.activeBookId!
    : books[0]?.id || current.activeBookId;
  const activeBook = books.find((book) => book.id === activeBookId) || books[0];
  const aiSettings = {
    ...current.aiSettings,
    ...(snapshot.aiSettings || {}),
    // Credentials are loaded separately from the account vault; preserve only the in-memory values here.
    openaiKey: current.aiSettings.openaiKey,
    anthropicKey: current.aiSettings.anthropicKey,
    geminiKey: current.aiSettings.geminiKey,
  };
  const ecosystem = {
    ...current.ecosystem,
    ...(snapshot.ecosystem || {}),
    supabaseAnonKey: current.ecosystem.supabaseAnonKey,
    linearApiKey: current.ecosystem.linearApiKey,
  };
  useAppStore.setState({
    theme: snapshot.theme || current.theme,
    activeRole: snapshot.activeRole || current.activeRole,
    books,
    deletedBookTombstones: snapshot.deletedBookTombstones || {},
    activeBookId,
    activeChapterId: snapshot.activeChapterId || activeBook?.chapters[0]?.id || '',
    activeSceneId: snapshot.activeSceneId || activeBook?.chapters[0]?.scenes?.[0]?.id || '',
    activeCharacterId: snapshot.activeCharacterId || activeBook?.characters[0]?.id || '',
    activeCodexId: snapshot.activeCodexId || activeBook?.codex[0]?.id || '',
    ignoredProofIssueIds: snapshot.ignoredProofIssueIds || [],
    aiSettings,
    ecosystem,
    editorPrefs: { ...current.editorPrefs, ...(snapshot.editorPrefs || {}) },
    writingActivity: snapshot.writingActivity || current.writingActivity,
    lastSavedAt: new Date().toISOString(),
  });
  persistAppSnapshot(useAppStore.getState());
}

export function useActiveBook(): BookProject {
  const books = useAppStore((s) => s.books);
  const activeBookId = useAppStore((s) => s.activeBookId);
  return books.find((b) => b.id === activeBookId) || books[0];
}
