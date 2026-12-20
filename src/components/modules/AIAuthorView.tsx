import React, { useEffect, useMemo, useRef, useState } from 'react';
import { jsonrepair } from 'jsonrepair';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  ClipboardCheck,
  Clock3,
  ExternalLink,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Square,
  Trash2,
  ShieldCheck,
  Sparkles,
  Target,
  Wand2,
  X,
} from 'lucide-react';
import { useActiveBook, useAppStore } from '../../store/useAppStore';
import { runAITask } from '../../lib/ai/aiEngine';
import { AI_AUTHOR_CONTEXT_KEY } from '../../lib/ai/authorContext';
import { AIProvider, AIAuthorReviewItem, BookProject, Chapter, CodexCategory } from '../../types';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';

interface AuthorProfile {
  enabled: boolean;
  authorized: boolean;
  canonAuthorized: boolean;
  brief: string;
  chaptersPerPass: number;
}

interface AuthorPlanChapter {
  number: number;
  title: string;
  synopsis: string;
  timelineLabel?: string;
  targetWords?: number;
  tensionScore?: number;
}

interface AuthorPlan {
  assessment?: string;
  requiredInput?: string[];
  chapters?: AuthorPlanChapter[];
  nextDirective?: string;
}

type AuthorCheckStatus = 'on_track' | 'needs_attention' | 'blocked';
type AuthorActionState = 'open' | 'done' | 'dismissed';

interface AuthorCheck {
  id: string;
  label: string;
  status: AuthorCheckStatus;
  detail: string;
}

interface AuthorSuggestedAction {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: 'high' | 'medium' | 'low';
  chapterNumber?: number;
  state: AuthorActionState;
}

interface AuthorAudit {
  status: AuthorCheckStatus;
  summary: string;
  checks: AuthorCheck[];
  actions: AuthorSuggestedAction[];
  checkedAt: string;
}

interface CorrectionPreview {
  chapterId: string;
  actionId?: string;
  instruction: string;
  original: string;
  revised: string;
  provider: AIProvider;
  model: string;
}

type CanonEntityKind = 'character' | 'codex' | 'plot_thread' | 'story_beat' | 'metadata';
type CanonOperation = 'create' | 'update' | 'delete';
type CanonProposalState = 'pending' | 'applied' | 'dismissed';
type AuthorRunStatus = 'idle' | 'running' | 'paused' | 'cancelled' | 'complete' | 'error';
type ReviewQueueFilter = 'all' | 'pending' | 'reviewed';

interface CanonProposal {
  id: string;
  entity: CanonEntityKind;
  operation: CanonOperation;
  targetName?: string;
  title: string;
  rationale: string;
  data: Record<string, any>;
  state: CanonProposalState;
}

interface CanonReview {
  summary: string;
  proposals: CanonProposal[];
  generatedAt: string;
  provider: AIProvider;
  model: string;
}

const AUDIT_STORAGE_KEY = 'folio_ai_author_audits_v1';
const CANON_STORAGE_KEY = 'folio_ai_author_canon_reviews_v1';

function loadAudits(): Record<string, AuthorAudit> {
  try {
    const raw = localStorage.getItem(AUDIT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function loadCanonReviews(): Record<string, CanonReview> {
  try {
    const raw = localStorage.getItem(CANON_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function normalizeName(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

function safeText(value: unknown, max = 5000): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function safeStringList(value: unknown, maxItems = 12): string[] {
  return Array.isArray(value) ? value.slice(0, maxItems).map((item) => safeText(item, 240)).filter(Boolean) : [];
}

function contentFingerprint(text: string): string {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function normalizeCanonProposals(raw: any): CanonProposal[] {
  const entities: CanonEntityKind[] = ['character', 'codex', 'plot_thread', 'story_beat', 'metadata'];
  const operations: CanonOperation[] = ['create', 'update', 'delete'];
  if (!Array.isArray(raw?.proposals)) return [];
  return raw.proposals.slice(0, 14).flatMap((proposal: any, index: number) => {
    if (!entities.includes(proposal.entity) || !operations.includes(proposal.operation)) return [];
    if (proposal.entity === 'metadata' && proposal.operation === 'delete') return [];
    const data = proposal.data && typeof proposal.data === 'object' && !Array.isArray(proposal.data) ? proposal.data : {};
    return [{
      id: String(proposal.id || `canon-${Date.now()}-${index}`),
      entity: proposal.entity as CanonEntityKind,
      operation: proposal.operation as CanonOperation,
      targetName: safeText(proposal.targetName, 160) || undefined,
      title: safeText(proposal.title, 180) || `${proposal.operation} ${proposal.entity.replace('_', ' ')}`,
      rationale: safeText(proposal.rationale, 800),
      data,
      state: 'pending' as const,
    }];
  });
}

function extractJsonObject(raw: string): string {
  const start = raw.indexOf('{');
  if (start < 0) throw new Error('The AI response did not contain a JSON object.');
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < raw.length; index += 1) {
    const char = raw[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return raw.slice(start, index + 1);
    }
  }
  throw new Error('The AI response contained an incomplete JSON object.');
}

function parseAuthorJson(raw: string): any {
  const candidate = extractJsonObject(raw);
  try {
    return JSON.parse(candidate);
  } catch {
    try {
      return JSON.parse(jsonrepair(candidate));
    } catch {
      throw new Error('The AI returned malformed structured data. Please retry the check; no book changes were made.');
    }
  }
}

function normalizeAudit(raw: any, chapterNumbers: Set<number>): Omit<AuthorAudit, 'checkedAt'> {
  const allowedStatuses: AuthorCheckStatus[] = ['on_track', 'needs_attention', 'blocked'];
  const status: AuthorCheckStatus = allowedStatuses.includes(raw?.status) ? raw.status : 'needs_attention';
  const checks: AuthorCheck[] = Array.isArray(raw?.checks)
    ? raw.checks.slice(0, 12).map((check: any, index: number) => ({
      id: String(check.id || `check-${index + 1}`),
      label: String(check.label || 'Story check'),
      status: allowedStatuses.includes(check.status) ? check.status : 'needs_attention',
      detail: String(check.detail || ''),
    }))
    : [];
  const actions: AuthorSuggestedAction[] = Array.isArray(raw?.actions)
    ? raw.actions.slice(0, 12).map((action: any, index: number) => {
      const chapterNumber = Number(action.chapterNumber);
      return {
        id: String(action.id || `action-${Date.now()}-${index}`),
        title: String(action.title || 'Review suggested action'),
        description: String(action.description || ''),
        category: String(action.category || 'editorial'),
        priority: action.priority === 'high' || action.priority === 'low' ? action.priority : 'medium',
        ...(chapterNumbers.has(chapterNumber) ? { chapterNumber } : {}),
        state: 'open',
      };
    })
    : [];
  return { status, summary: String(raw?.summary || 'Book health review complete.'), checks, actions };
}

function checkLabel(status: AuthorCheckStatus) {
  return status === 'on_track' ? 'On track' : status === 'blocked' ? 'Blocked' : 'Needs attention';
}

function checkTone(status: AuthorCheckStatus): 'sage' | 'danger' | 'brass' {
  return status === 'on_track' ? 'sage' : status === 'blocked' ? 'danger' : 'brass';
}

const DEFAULT_PROFILE: AuthorProfile = { enabled: false, authorized: false, canonAuthorized: false, brief: '', chaptersPerPass: 1 };
const PROFILE_STORAGE_KEY = 'folio_ai_author_profiles_v1';

function loadProfiles(): Record<string, AuthorProfile> {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function countWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function getBookRequirements(book: BookProject, brief: string) {
  const requirements: string[] = [];
  if (!book.title.trim()) requirements.push('Give this book a title in Book Portfolios.');
  if (!book.genre.trim()) requirements.push('Choose or enter a genre so the author can set appropriate expectations.');
  const hasPremise = Boolean(brief.trim() || book.metadata.logline.trim() || book.metadata.backCoverBlurb.trim());
  if (!hasPremise && !book.chapters.some((chapter) => chapter.content.trim() || chapter.synopsis.trim())) {
    requirements.push('Provide a premise, logline, or author brief. The AI can develop the plot and cast from that starting point.');
  }
  return requirements;
}

export const AIAuthorView: React.FC = () => {
  const book = useActiveBook();
  const aiSettings = useAppStore((s) => s.aiSettings);
  const createChapter = useAppStore((s) => s.createChapter);
  const updateChapter = useAppStore((s) => s.updateChapter);
  const updateBook = useAppStore((s) => s.updateBook);
  const createCharacter = useAppStore((s) => s.createCharacter);
  const updateCharacter = useAppStore((s) => s.updateCharacter);
  const deleteCharacter = useAppStore((s) => s.deleteCharacter);
  const createCodexEntry = useAppStore((s) => s.createCodexEntry);
  const updateCodexEntry = useAppStore((s) => s.updateCodexEntry);
  const addBeat = useAppStore((s) => s.addBeat);
  const updateBeat = useAppStore((s) => s.updateBeat);
  const addPlotThread = useAppStore((s) => s.addPlotThread);
  const addAIRun = useAppStore((s) => s.addAIRun);
  const createSnapshot = useAppStore((s) => s.createSnapshot);
  const selectChapter = useAppStore((s) => s.selectChapter);
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const stopRequested = useRef(false);
  const stopMode = useRef<'pause' | 'cancel'>('pause');
  const authorContextConsumed = useRef(false);

  const [profiles, setProfiles] = useState<Record<string, AuthorProfile>>(loadProfiles);
  const profile = profiles[book.id] || DEFAULT_PROFILE;
  const [running, setRunning] = useState(false);
  const [runStatus, setRunStatus] = useState<AuthorRunStatus>('idle');
  const [stopRequest, setStopRequest] = useState<'pause' | 'cancel' | null>(null);
  const [runStep, setRunStep] = useState({ current: '', completed: 0, total: 0 });
  const [progress, setProgress] = useState<string[]>([]);
  const [reviewQueueFilter, setReviewQueueFilter] = useState<ReviewQueueFilter>('all');
  const [expandedReviewIds, setExpandedReviewIds] = useState<string[]>([]);
  const [report, setReport] = useState('');
  const [requiredInput, setRequiredInput] = useState<string[]>([]);
  const [lastRunAt, setLastRunAt] = useState('');
  const [audits, setAudits] = useState<Record<string, AuthorAudit>>(loadAudits);
  const [auditRunning, setAuditRunning] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [canonReviews, setCanonReviews] = useState<Record<string, CanonReview>>(loadCanonReviews);
  const [canonRunning, setCanonRunning] = useState(false);
  const [canonError, setCanonError] = useState('');
  const [canonInstruction, setCanonInstruction] = useState('');
  const [selectedActionId, setSelectedActionId] = useState('');
  const [correctionChapterId, setCorrectionChapterId] = useState(book.chapters[0]?.id || '');
  const [correctionInstruction, setCorrectionInstruction] = useState('');
  const [correctionExcerpt, setCorrectionExcerpt] = useState('');
  const [correctionPreview, setCorrectionPreview] = useState<CorrectionPreview | null>(null);
  const [correctionRunning, setCorrectionRunning] = useState(false);

  const updateProfile = (patch: Partial<AuthorProfile>) => {
    setProfiles((current) => {
      const next = { ...current, [book.id]: { ...(current[book.id] || DEFAULT_PROFILE), ...patch } };
      try {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Local preferences are optional; authoring work itself is persisted in the book store.
      }
      return next;
    });
  };

  const selectedProvider: AIProvider = aiSettings.roleRouting.coauthor || aiSettings.activeProvider;
  const proseProvider: AIProvider = selectedProvider === 'offline_smart' ? 'gemini' : selectedProvider;
  const providerLabel = proseProvider === 'gemini' ? 'Gemini' : proseProvider === 'openai' ? 'OpenAI' : proseProvider === 'anthropic' ? 'Anthropic' : 'Ollama';
  const totalWords = useMemo(() => book.chapters.reduce((sum, chapter) => sum + countWords(chapter.content), 0), [book.chapters]);
  const plannedCount = book.chapters.filter((chapter) => chapter.synopsis.trim()).length;
  const authorReviewItems = book.aiAuthorReviewItems || [];
  const pendingAuthorReviews = authorReviewItems.filter((item) => item.status === 'pending');
  const reviewedAuthorItems = authorReviewItems.filter((item) => item.status !== 'pending');
  const visibleAuthorReviewItems = authorReviewItems.filter((item) => reviewQueueFilter === 'all'
    || (reviewQueueFilter === 'pending' ? item.status === 'pending' : item.status !== 'pending'));
  const pendingOutlineReview = pendingAuthorReviews.some((item) => item.kind === 'outline');
  const draftedCount = book.chapters.filter((chapter) => countWords(chapter.content) >= Math.max(250, chapter.targetWords * 0.72)).length;
  const targetChapterCount = Math.max(1, Math.ceil(book.targetTotalWords / 3200));
  const localRequirements = getBookRequirements(book, profile.brief);
  const audit = audits[book.id] || null;
  const canonReview = canonReviews[book.id] || null;
  const pendingCanonProposals = canonReview?.proposals.filter((proposal) => proposal.state === 'pending') || [];
  const openActions = audit?.actions.filter((action) => action.state === 'open') || [];
  const selectedAction = audit?.actions.find((action) => action.id === selectedActionId);
  const correctionComposerOpen = selectedActionId === 'manual' || Boolean(selectedAction);
  const localChecks: AuthorCheck[] = [
    {
      id: 'outline-coverage',
      label: 'Outline coverage',
      status: !book.chapters.length || plannedCount < book.chapters.length ? 'needs_attention' : 'on_track',
      detail: `${plannedCount} of ${book.chapters.length} chapters have a synopsis.`,
    },
    {
      id: 'draft-progress',
      label: 'Draft progress',
      status: totalWords >= book.targetTotalWords ? 'on_track' : totalWords > 0 ? 'needs_attention' : 'blocked',
      detail: `${draftedCount} chapters meet their draft target; ${totalWords.toLocaleString()} words of ${book.targetTotalWords.toLocaleString()}.`,
    },
    {
      id: 'timeline-coverage',
      label: 'Timeline placement',
      status: book.chapters.length > 0 && book.chapters.every((chapter) => chapter.timelineLabel && chapter.timelineLabel !== 'Unscheduled') ? 'on_track' : 'needs_attention',
      detail: `${book.chapters.filter((chapter) => chapter.timelineLabel && chapter.timelineLabel !== 'Unscheduled').length} chapters have a timeline placement.`,
    },
    {
      id: 'cast-grounding',
      label: 'Cast grounding',
      status: book.characters.length > 0 ? 'on_track' : 'needs_attention',
      detail: book.characters.length ? `${book.characters.length} character dossiers are available to ground scenes.` : 'No character dossiers yet; add key cast to help with voice and motivation continuity.',
    },
    {
      id: 'story-threads',
      label: 'Story threads & beats',
      status: book.plotThreads.length > 0 || book.storyBeats.length > 0 ? 'on_track' : 'needs_attention',
      detail: `${book.plotThreads.length} plot threads and ${book.storyBeats.length} story beats recorded.`,
    },
  ];

  useEffect(() => {
    try { localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(audits)); } catch { /* latest audit stays available for this session */ }
  }, [audits]);

  useEffect(() => {
    try { localStorage.setItem(CANON_STORAGE_KEY, JSON.stringify(canonReviews)); } catch { /* proposed changes remain available for this session */ }
  }, [canonReviews]);

  useEffect(() => {
    if (!book.chapters.some((chapter) => chapter.id === correctionChapterId)) {
      setCorrectionChapterId(book.chapters[0]?.id || '');
    }
  }, [book.id, book.chapters, correctionChapterId]);

  const updateActionState = (actionId: string, state: AuthorActionState) => {
    setAudits((current) => {
      const currentAudit = current[book.id];
      if (!currentAudit) return current;
      return {
        ...current,
        [book.id]: { ...currentAudit, actions: currentAudit.actions.map((action) => action.id === actionId ? { ...action, state } : action) },
      };
    });
  };

  const getLatestBook = () => useAppStore.getState().books.find((item) => item.id === book.id) || book;

  const requestPlan = async (prompt: string): Promise<AuthorPlan> => {
    const systemPrompt = [
      'You are FOLIO AI Author, a professional novelist and story-development director autonomously managing this specific book.',
      'Treat the supplied manuscript, current outline, character dossiers, Codex, plot threads, and timeline as canon. Preserve existing chapter titles, plot facts, character motives, voice, and continuity. Never replace finished prose or contradict it.',
      'Only ask the author for information that is genuinely blocking; make sensible craft decisions for all other gaps. Return strict JSON only with keys: assessment, requiredInput (string array; empty when not blocked), nextDirective, chapters (array of objects with number, title, synopsis, timelineLabel, targetWords, tensionScore).',
      'Create strong cause-and-effect, escalating stakes, purposeful scene turns, character-specific choices, and an ending that advances this book rather than generic genre filler. Keep synopsis and timeline concise and concrete.',
    ].join(' ');
    const model = aiSettings.geminiModel || 'gemini-3.5-flash-lite';
    let responseText = '';
    let serverError = '';

    try {
      const response = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'gemini', model, autoRotate: true, jsonMode: true, systemPrompt, prompt }),
      });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.text) responseText = String(data.text);
      else if (data?.error || data?.raw?.error?.message) serverError = String(data.error || data.raw.error.message);
    } catch {
      // Try the author’s own Gemini key below if the server proxy is unavailable.
    }

    if (!responseText && aiSettings.geminiKey.trim()) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(aiSettings.geminiKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: aiSettings.temperature },
          }),
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error?.message || `Gemini planning request failed (HTTP ${response.status}).`);
      responseText = data?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || '').join('') || '';
    }

    if (!responseText) {
      throw new Error(serverError || 'AI Author needs Gemini. Add a Gemini key in Settings → AI Hub or configure GEMINI_API_KEY on the server.');
    }
    return parseAuthorJson(responseText) as AuthorPlan;
  };

  const buildPlanningPrompt = (currentBook: BookProject, authorBrief: string, mode: 'start' | 'fill' | 'continue') => {
    const existingChapters = currentBook.chapters.map((chapter) =>
      `Ch. ${chapter.number} | ${chapter.title} | synopsis: ${chapter.synopsis || '[NEEDS PLAN]'} | words: ${countWords(chapter.content)} | ending: ${(chapter.content || '').slice(-500) || '[not drafted]'}`
    ).join('\n');
    const cast = currentBook.characters.slice(0, 18).map((character) =>
      `- ${character.name} (${character.role}, ${character.status}): ${character.tagline}; wants ${character.psychology.coreDesire}; fears ${character.psychology.coreFear}`
    ).join('\n');
    const codex = currentBook.codex.slice(0, 20).map((item) =>
      `- ${item.name} [${item.category}]: ${item.summary}; rules: ${(item.details || '').slice(0, 260)}`
    ).join('\n');
    const threads = currentBook.plotThreads.slice(0, 12).map((thread) => `- ${thread.name} (${thread.type}): ${thread.description}`).join('\n');
    const synopsisTarget = Math.max(1, Math.ceil(currentBook.targetTotalWords / 3200));
    const modeInstruction = mode === 'start'
      ? `Design the initial outline in up to ${Math.min(8, synopsisTarget)} sequential chapters, beginning at chapter 1. Return chapter synopses that build into a coherent complete story. This outline can be extended in later passes.`
      : mode === 'fill'
        ? 'Return chapter plans only for existing chapters marked [NEEDS PLAN]. Preserve their chapter numbers and current titles unless a title is an Untitled placeholder. Do not create duplicate chapter numbers.'
        : `Continue the existing outline with up to ${Math.min(8, Math.max(1, synopsisTarget - currentBook.chapters.length))} new sequential chapters after chapter ${currentBook.chapters.length}. Do not repeat or rewrite completed chapters.`;

    return [
      `AUTHORING MODE: ${modeInstruction}`,
      `BOOK: “${currentBook.title}” (${currentBook.genre}); target ${currentBook.targetTotalWords.toLocaleString()} words across about ${synopsisTarget} chapters.`,
      `AUTHOR BRIEF / CREATIVE BOUNDARIES:\n${authorBrief || currentBook.metadata.logline || currentBook.metadata.backCoverBlurb || 'Use the established manuscript and canon as the creative brief.'}`,
      `LOGLINE: ${currentBook.metadata.logline || 'Not set.'}`,
      `EXISTING CHAPTERS (canon; never overwrite completed prose):\n${existingChapters || 'No chapters yet.'}`,
      `CAST BIBLE:\n${cast || 'No characters established yet.'}`,
      `WORLD CODEX:\n${codex || 'No Codex entries yet.'}`,
      `PLOT THREADS:\n${threads || 'No plot threads recorded.'}`,
      `STORY BEATS:\n${currentBook.storyBeats.slice(0, 24).map((beat) => `- ${beat.act} · ${beat.label}: ${beat.description}`).join('\n') || 'No beats recorded.'}`,
      'If a user detail is not specified, invent a fitting option consistent with the book. Only place questions in requiredInput when a missing decision prevents a coherent next step.',
    ].join('\n\n');
  };

  const applyOutline = (plan: AuthorPlan, mode: 'start' | 'fill' | 'continue') => {
    const latest = getLatestBook();
    const chapters = Array.isArray(plan.chapters) ? plan.chapters : [];
    if (!chapters.length) throw new Error('AI Author returned no usable chapter plan. Please run the pass again.');
    if (mode === 'fill') {
      for (const item of chapters) {
        const existing = getLatestBook().chapters.find((chapter) => chapter.number === Number(item.number));
        if (!existing || existing.synopsis.trim()) continue;
        updateChapter(existing.id, {
          title: existing.title.startsWith('Untitled') && item.title?.trim() ? item.title.trim() : existing.title,
          synopsis: String(item.synopsis || '').trim(),
          timelineLabel: String(item.timelineLabel || existing.timelineLabel || 'Unscheduled'),
          targetWords: Math.min(7000, Math.max(500, Number(item.targetWords) || existing.targetWords || 3200)),
          tensionScore: Math.min(10, Math.max(1, Number(item.tensionScore) || existing.tensionScore)),
          status: existing.content.trim() ? existing.status : 'outline',
        });
      }
      return;
    }

    const startingNumber = mode === 'start' ? 1 : latest.chapters.length + 1;
    for (const [index, item] of chapters.entries()) {
      if (stopRequested.current) return;
      const itemNumber = Number(item.number) || startingNumber + index;
      const existing = getLatestBook().chapters.find((chapter) => chapter.number === itemNumber);
      if (existing) continue;
      createChapter();
      const afterCreate = getLatestBook();
      const created = afterCreate.chapters[afterCreate.chapters.length - 1];
      if (!created) continue;
      updateChapter(created.id, {
        title: String(item.title || `Chapter ${created.number}`).trim(),
        synopsis: String(item.synopsis || '').trim(),
        timelineLabel: String(item.timelineLabel || 'Unscheduled').trim(),
        targetWords: Math.min(7000, Math.max(500, Number(item.targetWords) || 3200)),
        tensionScore: Math.min(10, Math.max(1, Number(item.tensionScore) || 5)),
        status: 'outline',
      });
    }
  };

  const queueOutlineForReview = (plan: AuthorPlan, mode: 'start' | 'fill' | 'continue', provider: string, model: string, aiRunId: string) => {
    const latest = getLatestBook();
    const startNumber = mode === 'start' ? 1 : latest.chapters.length + 1;
    const seen = new Set<number>();
    const proposedChapters = (Array.isArray(plan.chapters) ? plan.chapters : []).flatMap((item, index) => {
      const number = Math.max(1, Number(item.number) || startNumber + index);
      const existing = latest.chapters.find((chapter) => chapter.number === number);
      if (seen.has(number) || (mode === 'fill' ? !existing || existing.synopsis.trim() : Boolean(existing))) return [];
      seen.add(number);
      return [{
        number,
        title: safeText(item.title, 180) || `Chapter ${number}`,
        synopsis: safeText(item.synopsis, 3000),
        timelineLabel: safeText(item.timelineLabel, 120) || 'Unscheduled',
        targetWords: Math.min(7000, Math.max(500, Number(item.targetWords) || 3200)),
        tensionScore: Math.min(10, Math.max(1, Number(item.tensionScore) || 5)),
      }];
    }).filter((item) => item.synopsis);
    if (!proposedChapters.length) throw new Error('AI Author did not return any new, usable chapter plans to review.');
    const review: AIAuthorReviewItem = {
      id: `author-outline-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'outline',
      status: 'pending',
      title: mode === 'fill' ? 'Complete missing chapter plans' : mode === 'continue' ? 'Plan the next story arc' : 'Propose the initial outline',
      summary: safeText(plan.assessment, 1000) || `${proposedChapters.length} chapter plan${proposedChapters.length === 1 ? '' : 's'} awaiting review.`,
      createdAt: new Date().toISOString(),
      provider,
      model,
      aiRunId,
      outlineMode: mode,
      proposedChapters,
    };
    updateBook(book.id, { aiAuthorReviewItems: [...(latest.aiAuthorReviewItems || []), review] });
    return proposedChapters.length;
  };

  const clearAuthorReviewQueue = () => {
    const latest = getLatestBook();
    const queue = latest.aiAuthorReviewItems || [];
    if (!queue.length) return;
    const message = `Clear all ${queue.length} AI Author queue item${queue.length === 1 ? '' : 's'}, including pending, approved, and rejected entries? This removes queue history only; changes already applied to the book will remain.`;
    if (!window.confirm(message)) return;
    updateBook(book.id, { aiAuthorReviewItems: [] });
    pushToast(`Cleared ${queue.length} AI Author queue item${queue.length === 1 ? '' : 's'}. Changes already applied to the book were not undone.`, 'info');
  };

  const setAuthorReviewState = (itemId: string, status: 'approved' | 'rejected') => {
    const latest = getLatestBook();
    const item = (latest.aiAuthorReviewItems || []).find((review) => review.id === itemId);
    if (!item || item.status !== 'pending') return;
    try {
      if (status === 'approved' && item.kind === 'outline') {
        if (!item.outlineMode || !item.proposedChapters?.length) throw new Error('This outline review is incomplete. Reject it and request a fresh plan.');
        applyOutline({ chapters: item.proposedChapters }, item.outlineMode);
      } else if (status === 'approved' && item.kind === 'chapter_draft') {
        const chapter = latest.chapters.find((candidate) => candidate.id === item.chapterId);
        if (!chapter) throw new Error('The target chapter no longer exists. This draft was not applied.');
        if (contentFingerprint(chapter.content) !== item.baseContentHash) throw new Error('The manuscript changed after this draft was generated. Reject this stale draft and run AI Author again.');
        const updatedContent = chapter.content.trimEnd() ? `${chapter.content.trimEnd()}\n\n${item.draftText || ''}` : item.draftText || '';
        if (chapter.content.trim()) createSnapshot(chapter.id, `Before approved AI Author draft · ${new Date().toLocaleString()}`);
        updateChapter(chapter.id, {
          content: updatedContent,
          status: countWords(updatedContent) >= chapter.targetWords * 0.72 ? 'first_draft' : 'drafting',
        });
      }
      const afterApply = getLatestBook();
      updateBook(book.id, {
        aiAuthorReviewItems: (afterApply.aiAuthorReviewItems || []).map((review) => review.id === itemId
          ? { ...review, status, reviewedAt: new Date().toISOString() }
          : review),
        aiHistory: item.aiRunId && status === 'approved'
          ? afterApply.aiHistory.map((run) => run.id === item.aiRunId ? { ...run, applied: true } : run)
          : afterApply.aiHistory,
      });
      pushToast(status === 'approved' ? 'AI Author changes approved and applied to the manuscript.' : 'AI Author changes rejected; manuscript unchanged.', status === 'approved' ? 'success' : 'info');
    } catch (error) {
      setReport(error instanceof Error ? error.message : 'Could not review this AI Author submission.');
    }
  };

  const runBookHealthCheck = async () => {
    if (auditRunning) return;
    setAuditRunning(true);
    setAuditError('');
    try {
      const latest = getLatestBook();
      const context = [
        `TITLE / GENRE: ${latest.title} · ${latest.genre}`,
        `WORD TARGET: ${latest.targetTotalWords} · CURRENT WORDS: ${latest.chapters.reduce((sum, chapter) => sum + countWords(chapter.content), 0)}`,
        `CHAPTERS:\n${latest.chapters.map((chapter) => `Ch ${chapter.number} [${chapter.status}] ${chapter.title} | ${countWords(chapter.content)} / ${chapter.targetWords} words | timeline: ${chapter.timelineLabel || 'unplaced'} | POV: ${latest.characters.find((character) => character.id === chapter.povCharacterId)?.name || 'unassigned'}\nSynopsis: ${chapter.synopsis || 'MISSING'}\nEnding: ${(chapter.content || '').slice(-260) || 'NO DRAFT'}`).join('\n') || 'No chapters.'}`,
        `CHARACTERS:\n${latest.characters.slice(0, 18).map((character) => `${character.name} (${character.role}): wants ${character.psychology.coreDesire}; fears ${character.psychology.coreFear}; arc ${character.psychology.arcSummary}`).join('\n') || 'No dossiers.'}`,
        `PLOT THREADS:\n${latest.plotThreads.slice(0, 16).map((thread) => `${thread.name} (${thread.type}): ${thread.description}`).join('\n') || 'None recorded.'}`,
        `STORY BEATS:\n${latest.storyBeats.slice(0, 24).map((beat) => `${beat.act} / ${beat.label}: ${beat.description} [${beat.completed ? 'complete' : 'open'}]`).join('\n') || 'None recorded.'}`,
        `WORLD CODEX:\n${latest.codex.slice(0, 20).map((entry) => `${entry.name}: ${entry.summary}`).join('\n') || 'None recorded.'}`,
        `AUTHOR BRIEF: ${profile.brief || latest.metadata.logline || latest.metadata.backCoverBlurb || 'Not provided.'}`,
      ].join('\n\n');
      const prompt = [
        'Perform a practical book-health and continuity audit. Look for status/progress problems, outline gaps, pacing or escalation concerns, character/POV consistency, unplaced timeline events, unresolved or dropped threads, canon risks, and the next highest-value authoring steps.',
        'Be specific to this book. Do not invent evidence; distinguish a real issue from missing metadata. Return strict JSON only: {"status":"on_track|needs_attention|blocked","summary":"...","checks":[{"id":"short-id","label":"...","status":"on_track|needs_attention|blocked","detail":"evidence and recommendation"}],"actions":[{"id":"short-id","title":"imperative action","description":"specific next step and why","category":"continuity|structure|character|pacing|world|revision|planning|author_input","priority":"high|medium|low","chapterNumber":number|null}]}. Include 5-9 checks and 3-8 ordered actions. Link an action to a chapterNumber only when it refers to an existing chapter. The recommendations are proposals, not permission to change text.',
        `BOOK MATERIAL:\n${context}`,
      ].join('\n\n');
      const result = await runAITask({
        role: 'dev_editor',
        prompt,
        book: latest,
        settings: aiSettings,
        forceProvider: proseProvider,
      });
      if (!result.isLiveApi) throw new Error('The book-health check needs a live AI provider. Configure one in AI Settings, then retry.');
      const parsed = parseAuthorJson(result.text);
      if (!parsed || typeof parsed !== 'object') throw new Error('The AI returned an unreadable health check. Please run it again.');
      const normalized = normalizeAudit(parsed, new Set(latest.chapters.map((chapter) => chapter.number)));
      if (!normalized.checks.length) throw new Error('The AI returned no status checks. Please run the audit again.');
      const nextAudit: AuthorAudit = { ...normalized, checkedAt: new Date().toISOString() };
      setAudits((current) => ({ ...current, [book.id]: nextAudit }));
      setReport(`Book health check complete: ${nextAudit.summary}`);
      addAIRun({ provider: result.providerUsed, model: result.modelUsed, role: 'dev_editor', prompt, output: result.text, applied: false });
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : 'The book-health check failed.');
    } finally {
      setAuditRunning(false);
    }
  };

  const runCanonWorkshop = async (instruction = canonInstruction) => {
    if (canonRunning) return;
    if (pendingCanonProposals.length && !window.confirm('Replace the current review? Pending proposals will be discarded.')) return;
    setCanonRunning(true);
    setCanonError('');
    try {
      const latest = getLatestBook();
      const alignStoryBeats = /align.{0,40}beats|beats.{0,40}align/i.test(instruction);
      const material = [
        `BOOK: ${latest.title} · ${latest.genre}`,
        `AUTHOR DIRECTION: ${profile.brief || latest.metadata.logline || 'Use the existing manuscript and canon.'}`,
        `CHARACTERS:\n${latest.characters.map((character) => `${character.name} [${character.role}] ${character.tagline}; age ${character.age}; occupation ${character.occupation}; origin ${character.origin}; desire ${character.psychology.coreDesire}; fear ${character.psychology.coreFear}; arc ${character.psychology.arcSummary}; voice ${character.voice.speechPattern}`).join('\n') || 'No character dossiers yet.'}`,
        `WORLD CODEX:\n${latest.codex.map((entry) => `${entry.name} [${entry.category}] ${entry.summary}; details ${entry.details.slice(0, 350)}`).join('\n') || 'No Codex entries yet.'}`,
        `PLOT THREADS:\n${latest.plotThreads.map((thread) => {
          const chapterBeats = Object.entries(thread.cells || {}).map(([chapterId, note]) => {
            const chapter = latest.chapters.find((item) => item.id === chapterId);
            return `${chapter ? `Ch. ${chapter.number} ${chapter.title}` : chapterId}: ${note}`;
          }).join(' | ');
          return `${thread.name} [${thread.type}] ${thread.description}${chapterBeats ? `\nThread progression: ${chapterBeats}` : ''}`;
        }).join('\n') || 'No plot threads yet.'}`,
        `TIMELINE EVENTS:\n${(latest.timelineEvents || []).map((event) => {
          const chapter = latest.chapters.find((item) => item.id === event.chapterId);
          return `${chapter ? `Ch. ${chapter.number}` : event.chapterId} · ${event.title}: ${event.description}`;
        }).join('\n') || 'No timeline events yet.'}`,
        `ACTIVE BEAT FRAMEWORK: ${latest.activeFramework}`,
        `STORY BEATS:\n${latest.storyBeats.map((beat) => `${beat.order}. ${beat.act}: ${beat.label} (${beat.targetPercent}%) [${beat.completed ? 'complete' : 'open'}; linked chapter ${beat.linkedChapterId || 'none'}] ${beat.description}`).join('\n') || 'No beats yet.'}`,
        `CHAPTERS:\n${latest.chapters.map((chapter) => {
          const opening = chapter.content.trim().slice(0, 420);
          const ending = chapter.content.trim().length > 700 ? chapter.content.trim().slice(-280) : '';
          return `Ch. ${chapter.number} [id: ${chapter.id}] ${chapter.title} [${chapter.status}] timeline ${chapter.timelineLabel}; synopsis: ${chapter.synopsis || 'none'}; prose evidence: ${opening || 'no prose'}${ending ? ` … [ending] ${ending}` : ''}`;
        }).join('\n') || 'No chapters yet.'}`,
        `CURRENT PITCH: ${latest.metadata.logline}\nBACK-COVER COPY: ${latest.metadata.backCoverBlurb}`,
      ].join('\n\n');
      const prompt = [
        alignStoryBeats
          ? 'Act as a continuity-focused developmental editor. Compare every existing story beat with this book’s actual chapter synopses, drafted prose, plot threads, character arcs, timeline, and author direction. Propose only evidence-based updates to beats that are genuinely out of sync. Keep the active framework, preserve supported beats, maintain causal order, and never invent new plot facts. Do not create or delete beats in alignment mode.'
          : 'Act as the book’s story-bible editor. Propose concrete, canon-consistent changes that improve missing or weak worldbuilding, cast depth, relationships implied by the story, plot-thread tracking, story beats, or the book pitch.',
        `AUTHOR'S SPECIFIC REQUEST: ${instruction.trim().slice(0, 5000) || 'No specific request; identify the highest-value story-bible gaps and opportunities.'}`,
        alignStoryBeats
          ? 'Return strict JSON only with a summary and proposals. For each changed beat, use entity "story_beat", operation "update", and targetName equal to the beat’s exact current label. The rationale must cite the chapter number(s) that support the correction. Use only supported beat fields: act, label, description, targetPercent (0–100), and linkedChapterId (an exact chapter ID from the chapter list, or empty). Return no more than 8 proposals; return an empty proposals array when the existing beats are already supported. Do not rewrite chapter text or propose other entity types.'
          : 'Return strict JSON only: {"summary":"...","proposals":[{"id":"...","entity":"character|codex|plot_thread|story_beat|metadata","operation":"create|update|delete","targetName":"exact existing name for update/delete, empty for create","title":"short action title","rationale":"why this helps this specific book","data":{...}}]}. Return 2-8 proposals, prioritized. Updates/deletes must target exact existing names. Avoid duplicate characters or lore. Do not rewrite manuscript chapters here. Never delete unless an existing entry is clearly redundant, contradicted by established canon, and not referenced by chapters/threads; deletion still requires explicit author confirmation.',
        'Character data may use name, role, tagline, age, occupation, origin, status, aliases, personalityTraits, flaws, virtues, bio, notes, psychology (archetype, coreDesire, coreFear, ghostWound, misbeliefLie, truthNeeded, arcType, arcSummary, moralAlignment), and voice (speechPattern, vocabularyLevel, verbalTics, sampleLine). Codex data may use name, category, summary, details, tags, pronunciation, era, spellcheckSafe, color. Plot-thread data may use name, type, description. Story-beat data may use act, label, description, targetPercent. Metadata data may use logline, backCoverBlurb, authorBio, dedication, epigraph, acknowledgments, keywords, compTitles, genre, or portfolioThemes. Only include fields that actually need changes.',
        `BOOK BIBLE MATERIAL:\n${material}`,
      ].join('\n\n');
      const result = await runAITask({ role: 'dev_editor', prompt, book: latest, settings: aiSettings, forceProvider: proseProvider });
      if (!result.isLiveApi) throw new Error('Canon proposals need a live AI provider. Configure one in AI Settings, then retry.');
      const parsed = parseAuthorJson(result.text);
      const proposals = normalizeCanonProposals(parsed);
      if (!proposals.length) throw new Error('The AI returned no usable Codex, character, or story-bible proposals. Try again with more book context.');
      const review: CanonReview = {
        summary: safeText(parsed.summary, 1000) || 'Review these proposed additions and edits to your story bible.',
        proposals,
        generatedAt: new Date().toISOString(),
        provider: result.providerUsed,
        model: result.modelUsed,
      };
      setCanonReviews((current) => ({ ...current, [book.id]: review }));
      addAIRun({ provider: result.providerUsed, model: result.modelUsed, role: 'dev_editor', prompt, output: result.text, applied: false });
    } catch (error) {
      setCanonError(error instanceof Error ? error.message : 'Could not prepare story-bible proposals.');
    } finally {
      setCanonRunning(false);
    }
  };

  useEffect(() => {
    if (authorContextConsumed.current) return;
    authorContextConsumed.current = true;
    try {
      const raw = localStorage.getItem(AI_AUTHOR_CONTEXT_KEY);
      if (!raw) return;
      localStorage.removeItem(AI_AUTHOR_CONTEXT_KEY);
      const request = JSON.parse(raw) as { bookId?: unknown; instruction?: unknown };
      if (request.bookId !== book.id || typeof request.instruction !== 'string' || !request.instruction.trim()) return;
      setCanonInstruction(request.instruction);
      void runCanonWorkshop(request.instruction);
    } catch {
      localStorage.removeItem(AI_AUTHOR_CONTEXT_KEY);
    }
  }, [book.id]);

  const setCanonProposalState = (proposalId: string, state: CanonProposalState) => {
    setCanonReviews((current) => {
      const review = current[book.id];
      if (!review) return current;
      return {
        ...current,
        [book.id]: { ...review, proposals: review.proposals.map((proposal) => proposal.id === proposalId ? { ...proposal, state } : proposal) },
      };
    });
  };

  const applyCanonProposal = (proposal: CanonProposal) => {
    if (proposal.state !== 'pending') return;
    if (!profile.canonAuthorized) {
      setCanonError('Authorize story-bible changes before applying proposals. Each proposal still needs its own approval.');
      return;
    }
    const latest = getLatestBook();
    const data = proposal.data;
    const targetName = proposal.targetName || safeText(data.targetName, 180);
    const matchByName = <T extends { name: string }>(items: T[], name: string) => items.filter((item) => normalizeName(item.name) === normalizeName(name));

    if (proposal.operation === 'delete' && !window.confirm(`Delete “${targetName}” from ${proposal.entity.replace('_', ' ')}? This is destructive and may remove linked references.`)) return;

    try {
      if (proposal.entity === 'character') {
        const match = proposal.operation === 'create' ? null : matchByName(latest.characters, targetName);
        if (proposal.operation !== 'create' && match?.length !== 1) throw new Error(match?.length ? `More than one character is named “${targetName}”; rename or resolve the duplicate first.` : `Could not find character “${targetName}”.`);
        const existing = match?.[0];
        if (proposal.operation === 'delete') {
          deleteCharacter(existing!.id);
        } else {
          const name = safeText(data.name, 100) || existing?.name || '';
          if (!name) throw new Error('Character proposal needs a name.');
          if (matchByName(latest.characters, name).some((character) => character.id !== existing?.id)) throw new Error(`“${name}” already exists in the Cast Bible.`);
          const roles = ['protagonist', 'antagonist', 'mentor', 'ally', 'foil', 'supporting'];
          const statuses = ['alive', 'deceased', 'unknown', 'transformed'];
          const arcs = ['positive', 'negative', 'flat'];
          const patch: Record<string, any> = {
            name,
            ...(roles.includes(data.role) ? { role: data.role } : {}),
            ...(['tagline', 'age', 'occupation', 'origin', 'bio', 'notes'].reduce((out, key) => { const value = safeText(data[key], key === 'bio' ? 3000 : 600); if (value) out[key] = value; return out; }, {} as Record<string, string>)),
            ...(statuses.includes(data.status) ? { status: data.status } : {}),
            ...(Array.isArray(data.aliases) ? { aliases: safeStringList(data.aliases) } : {}),
            ...(Array.isArray(data.personalityTraits) ? { personalityTraits: safeStringList(data.personalityTraits) } : {}),
            ...(Array.isArray(data.flaws) ? { flaws: safeStringList(data.flaws) } : {}),
            ...(Array.isArray(data.virtues) ? { virtues: safeStringList(data.virtues) } : {}),
          };
          if (data.psychology && typeof data.psychology === 'object') {
            const psychology: Record<string, any> = { ...(existing?.psychology || {}) };
            for (const key of ['archetype', 'mbti', 'enneagram', 'coreDesire', 'coreFear', 'ghostWound', 'misbeliefLie', 'truthNeeded', 'arcSummary', 'moralAlignment']) {
              if (typeof data.psychology[key] === 'string') psychology[key] = safeText(data.psychology[key], 700);
            }
            if (arcs.includes(data.psychology.arcType)) psychology.arcType = data.psychology.arcType;
            patch.psychology = psychology;
          }
          if (data.voice && typeof data.voice === 'object') {
            const voice: Record<string, any> = { ...(existing?.voice || {}) };
            for (const key of ['speechPattern', 'vocabularyLevel', 'verbalTics', 'sampleLine']) {
              if (typeof data.voice[key] === 'string') voice[key] = safeText(data.voice[key], 700);
            }
            patch.voice = voice;
          }
          if (existing) updateCharacter(existing.id, patch);
          else {
            createCharacter(name, roles.includes(data.role) ? data.role : 'supporting');
            const createdId = useAppStore.getState().activeCharacterId;
            if (createdId) updateCharacter(createdId, patch);
          }
        }
      } else if (proposal.entity === 'codex') {
        const match = proposal.operation === 'create' ? null : matchByName(latest.codex, targetName);
        if (proposal.operation !== 'create' && match?.length !== 1) throw new Error(match?.length ? `More than one Codex entry is named “${targetName}”; resolve the duplicate first.` : `Could not find Codex entry “${targetName}”.`);
        const existing = match?.[0];
        if (proposal.operation === 'delete') {
          updateBook(book.id, {
            codex: latest.codex.filter((entry) => entry.id !== existing!.id).map((entry) => ({ ...entry, relatedIds: (entry.relatedIds || []).filter((id) => id !== existing!.id) })),
            chapters: latest.chapters.map((chapter) => ({
              ...chapter,
              codexIds: (chapter.codexIds || []).filter((id) => id !== existing!.id),
              scenes: chapter.scenes?.map((scene) => ({ ...scene, codexIds: (scene.codexIds || []).filter((id) => id !== existing!.id) })),
            })),
          });
        } else {
          const name = safeText(data.name, 120) || existing?.name || '';
          if (!name) throw new Error('Codex proposal needs an entry name.');
          if (matchByName(latest.codex, name).some((entry) => entry.id !== existing?.id)) throw new Error(`“${name}” already exists in the World Codex.`);
          const categories: CodexCategory[] = ['location', 'faction', 'system', 'artifact', 'culture', 'history', 'glossary'];
          const patch: Record<string, any> = { name };
          if (categories.includes(data.category)) patch.category = data.category;
          for (const key of ['summary', 'details', 'pronunciation', 'era', 'color']) { const value = safeText(data[key], key === 'details' ? 3500 : 800); if (value) patch[key] = value; }
          if (Array.isArray(data.tags)) patch.tags = safeStringList(data.tags);
          if (typeof data.spellcheckSafe === 'boolean') patch.spellcheckSafe = data.spellcheckSafe;
          if (existing) updateCodexEntry(existing.id, patch);
          else createCodexEntry({ name, category: categories.includes(data.category) ? data.category : 'glossary', summary: '', details: '', tags: [], relatedIds: [], color: '#64748B', spellcheckSafe: true, ...patch });
        }
      } else if (proposal.entity === 'plot_thread') {
        const match = proposal.operation === 'create' ? null : matchByName(latest.plotThreads, targetName);
        if (proposal.operation !== 'create' && match?.length !== 1) throw new Error(match?.length ? `More than one plot thread is named “${targetName}”; resolve the duplicate first.` : `Could not find plot thread “${targetName}”.`);
        const existing = match?.[0];
        if (proposal.operation === 'delete') {
          updateBook(book.id, { plotThreads: latest.plotThreads.filter((thread) => thread.id !== existing!.id), timelineEvents: (latest.timelineEvents || []).filter((event) => event.threadId !== existing!.id) });
        } else {
          const name = safeText(data.name, 140) || existing?.name || '';
          if (!name) throw new Error('Plot-thread proposal needs a name.');
          if (matchByName(latest.plotThreads, name).some((thread) => thread.id !== existing?.id)) throw new Error(`“${name}” already exists in Plot Threads.`);
          const types = ['main', 'subplot', 'character', 'mystery', 'theme'];
          const patch = {
            name,
            description: safeText(data.description, 1200) || existing?.description || '',
            type: (types.includes(data.type) ? data.type : existing?.type || 'subplot') as BookProject['plotThreads'][number]['type'],
          };
          if (existing) updateBook(book.id, { plotThreads: latest.plotThreads.map((thread) => thread.id === existing.id ? { ...thread, ...patch } : thread) });
          else {
            addPlotThread(name, patch.type, '#8B6B45');
            const createdThread = getLatestBook().plotThreads.find((thread) => normalizeName(thread.name) === normalizeName(name));
            if (createdThread && patch.description) updateBook(book.id, { plotThreads: getLatestBook().plotThreads.map((thread) => thread.id === createdThread.id ? { ...thread, description: patch.description } : thread) });
          }
        }
      } else if (proposal.entity === 'story_beat') {
        const match = proposal.operation === 'create' ? null : latest.storyBeats.filter((beat) => normalizeName(beat.label) === normalizeName(targetName));
        if (proposal.operation !== 'create' && match?.length !== 1) throw new Error(match?.length ? `More than one beat is called “${targetName}”; resolve the duplicate first.` : `Could not find story beat “${targetName}”.`);
        const existing = match?.[0];
        if (proposal.operation === 'delete') updateBook(book.id, { storyBeats: latest.storyBeats.filter((beat) => beat.id !== existing!.id) });
        else {
          const label = safeText(data.label, 160) || existing?.label || '';
          const description = safeText(data.description, 1500) || existing?.description || '';
          if (!label || !description) throw new Error('Story-beat proposal needs both a label and description.');
          if (latest.storyBeats.some((beat) => beat.id !== existing?.id && normalizeName(beat.label) === normalizeName(label))) throw new Error(`“${label}” already exists in Story Beats.`);
          const proposedTarget = Number(data.targetPercent);
          const targetPercent = Number.isFinite(proposedTarget) ? Math.min(100, Math.max(0, proposedTarget)) : existing?.targetPercent || 0;
          const act = safeText(data.act, 100);
          const hasLinkedChapterProposal = Object.prototype.hasOwnProperty.call(data, 'linkedChapterId');
          const proposedChapterId = safeText(data.linkedChapterId, 160);
          const linkedChapterId = proposedChapterId && latest.chapters.some((chapter) => chapter.id === proposedChapterId)
            ? proposedChapterId
            : undefined;
          if (existing) {
            updateBeat(existing.id, {
              label,
              description,
              targetPercent,
              ...(act ? { act } : {}),
              ...(hasLinkedChapterProposal ? { linkedChapterId } : {}),
            });
          } else addBeat(act || 'Act', label, description, targetPercent);
        }
      } else if (proposal.entity === 'metadata') {
        const metadataPatch: Record<string, any> = {};
        const stringKeys = ['logline', 'backCoverBlurb', 'authorBio', 'dedication', 'epigraph', 'acknowledgments'];
        for (const key of stringKeys) if (typeof data[key] === 'string' && data[key].trim()) metadataPatch[key] = safeText(data[key], key === 'backCoverBlurb' ? 2400 : 1200);
        for (const key of ['keywords', 'compTitles']) if (Array.isArray(data[key])) metadataPatch[key] = safeStringList(data[key]);
        const bookPatch: Record<string, any> = { ...(Object.keys(metadataPatch).length ? { metadata: { ...latest.metadata, ...metadataPatch } } : {}) };
        if (typeof data.genre === 'string' && data.genre.trim()) bookPatch.genre = safeText(data.genre, 100);
        if (Array.isArray(data.portfolioThemes)) bookPatch.portfolioThemes = safeStringList(data.portfolioThemes);
        if (!Object.keys(bookPatch).length) throw new Error('Metadata proposal contains no supported fields.');
        updateBook(book.id, bookPatch);
      }

      setCanonProposalState(proposal.id, 'applied');
      setCanonError('');
      pushToast(`Applied story-bible proposal: ${proposal.title}`, 'success');
    } catch (error) {
      setCanonError(error instanceof Error ? error.message : 'Could not apply that story-bible proposal.');
    }
  };

  const prepareCorrection = async (action?: AuthorSuggestedAction, autoSelectPassage = false) => {
    const latest = getLatestBook();
    const chapter = (action?.chapterNumber ? latest.chapters.find((item) => item.number === action.chapterNumber) : undefined)
      || latest.chapters.find((item) => item.id === correctionChapterId);
    if (!chapter) {
      setAuditError('Choose a chapter before preparing a correction.');
      return;
    }
    const excerpt = correctionExcerpt.trim();
    const instruction = (action ? `${action.title}. ${action.description}` : correctionInstruction).trim();
    const resolveSuggestedAction = Boolean(action && (autoSelectPassage || !excerpt));
    if (!instruction) {
      setAuditError('Enter what should be corrected, or choose a suggested action.');
      return;
    }
    if (!resolveSuggestedAction && !excerpt) {
      setAuditError('Paste the exact passage to correct. AI Author will change only that passage.');
      return;
    }
    if (!resolveSuggestedAction && excerpt.length > 1800) {
      setAuditError('Keep the selected passage under 1,800 characters for a focused, reviewable correction.');
      return;
    }
    if (!resolveSuggestedAction && chapter.content.split(excerpt).length - 1 !== 1) {
      const occurrences = chapter.content.split(excerpt).length - 1;
      setAuditError(occurrences === 0
        ? 'That exact passage is not in the selected chapter. Copy it from the current manuscript and try again.'
        : 'That passage appears more than once. Include a little more surrounding text so the target is unique.');
      return;
    }

    setCorrectionRunning(true);
    setAuditError('');
    setCorrectionPreview(null);
    try {
      const provider = proseProvider;
      const prompt = resolveSuggestedAction
        ? [
          `Resolve this suggested editorial action in Chapter ${chapter.number}, “${chapter.title}”, by proposing one focused passage-level correction.`,
          `EDITORIAL ACTION: ${instruction}`,
          'Choose one exact, contiguous excerpt from the chapter that can directly address the action. Return strict JSON only: {"original":"exact verbatim excerpt from the chapter, at most 1,800 characters","revised":"the corrected passage"}. The original must be copied exactly and must occur exactly once in the chapter. Preserve POV, tense, voice, canon, character intent, and unaffected meaning. Do not rewrite the whole chapter. If this chapter has no suitable passage or the action cannot be resolved with a prose edit, return {"original":"","revised":"","reason":"why no safe targeted correction is possible"}.',
          `CHAPTER TEXT:\n${chapter.content}`,
        ].join('\n\n')
        : [
          `Correct only this exact passage from Chapter ${chapter.number}, “${chapter.title}”.`,
          `EDITORIAL ACTION: ${instruction}`,
          'Preserve the established POV, tense, voice, facts, character intent, and all unaffected meaning. Keep the correction focused; do not add a preface, explanation, markdown, quotation marks, or rewrite the full chapter. Return only the revised passage.',
          `EXACT PASSAGE TO REVISE:\n${excerpt}`,
          `NEARBY CONTEXT FOR CONTINUITY (do not reproduce outside the passage):\n${chapter.content.slice(Math.max(0, chapter.content.indexOf(excerpt) - 320), chapter.content.indexOf(excerpt))}\n[PASSAGE]\n${chapter.content.slice(chapter.content.indexOf(excerpt) + excerpt.length, chapter.content.indexOf(excerpt) + excerpt.length + 320)}`,
        ].join('\n\n');
      const result = await runAITask({ role: 'line_editor', prompt, book: latest, chapter, settings: aiSettings, forceProvider: provider });
      if (!result.isLiveApi) throw new Error('A live writing model is required to prepare a correction. Check the provider in AI Settings.');
      let original = excerpt;
      let revised = '';
      if (resolveSuggestedAction) {
        const parsed = parseAuthorJson(result.text);
        original = typeof parsed?.original === 'string' ? parsed.original : '';
        revised = typeof parsed?.revised === 'string' ? parsed.revised : '';
        if (!original || !revised) throw new Error(parsed?.reason || 'AI Author could not find a safe, targeted passage for this action. Choose a specific chapter or refine the action.');
        if (original.length > 1800 || chapter.content.split(original).length - 1 !== 1) throw new Error('AI Author did not return one exact, unique passage from this chapter. Nothing was changed; try again.');
      } else {
        revised = result.text.trim().replace(/^```(?:\w+)?\s*|\s*```$/g, '');
      }
      if (!revised || revised === original) throw new Error('The model did not produce a changed passage. Adjust the instruction and try again.');
      setCorrectionPreview({ chapterId: chapter.id, actionId: action?.id, instruction, original, revised, provider: result.providerUsed, model: result.modelUsed });
      addAIRun({ provider: result.providerUsed, model: result.modelUsed, role: 'line_editor', chapterId: chapter.id, prompt, output: revised, applied: false });
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : 'Could not prepare the correction.');
    } finally {
      setCorrectionRunning(false);
    }
  };

  const applyCorrection = () => {
    if (!correctionPreview) return;
    const latest = getLatestBook();
    const chapter = latest.chapters.find((item) => item.id === correctionPreview.chapterId);
    if (!chapter) {
      setAuditError('The chapter no longer exists. The correction was not applied.');
      return;
    }
    if (chapter.content.split(correctionPreview.original).length - 1 !== 1) {
      setAuditError('The chapter changed after this preview was prepared. Nothing was applied; refresh the passage and prepare a new correction.');
      return;
    }
    createSnapshot(chapter.id, `Before AI Author correction · ${new Date().toLocaleString()}`);
    updateChapter(chapter.id, { content: chapter.content.replace(correctionPreview.original, () => correctionPreview.revised), status: 'revision' });
    if (correctionPreview.actionId) updateActionState(correctionPreview.actionId, 'done');
    pushToast(`Correction applied to Chapter ${chapter.number}; the previous text is in snapshots.`, 'success');
    setCorrectionPreview(null);
    setCorrectionExcerpt('');
    setCorrectionInstruction('');
    setAuditError('');
  };

  const getRequestedStopMode = () => stopMode.current as 'pause' | 'cancel';

  const runAuthoringPass = async () => {
    if (running) return;
    const startBook = getLatestBook();
    const missing = getBookRequirements(startBook, profile.brief);
    setRequiredInput(missing);
    if (missing.length) {
      setReport('AI Author paused before making changes. Add the required book information, then run another pass.');
      return;
    }
    if (!profile.authorized) {
      setReport('Authorize AI Author to prepare chapter plans and draft submissions for review. Nothing is added to the manuscript until you approve it.');
      return;
    }
    if (pendingOutlineReview) {
      setReport('Review the pending chapter plan before asking AI Author to create another outline.');
      return;
    }

    stopRequested.current = false;
    stopMode.current = 'pause';
    setStopRequest(null);
    setRunning(true);
    setRunStatus('running');
    setRunStep({ current: 'Reviewing book context and choosing the next safe action', completed: 0, total: 0 });
    setProgress([]);
    setReport('AI Author is reviewing the manuscript, story plan, cast, and Codex before choosing the next safe actions.');
    setRequiredInput([]);
    const addProgress = (line: string) => setProgress((current) => [...current, line]);

    try {
      let currentBook = getLatestBook();
      const targetChapters = Math.max(1, Math.ceil(currentBook.targetTotalWords / 3200));
      const missingSynopsis = currentBook.chapters.some((chapter) => !chapter.synopsis.trim());
      const hasAnyOutline = currentBook.chapters.some((chapter) => chapter.synopsis.trim());
      const hasWorkToDraft = currentBook.chapters.some((chapter) => {
        const words = countWords(chapter.content);
        return chapter.synopsis.trim() && words < Math.max(250, chapter.targetWords * 0.72);
      });
      let planMode: 'start' | 'fill' | 'continue' | null = null;
      if (!currentBook.chapters.length) planMode = 'start';
      else if (missingSynopsis && !hasAnyOutline) planMode = 'fill';
      else if (missingSynopsis) planMode = 'fill';
      else if (!hasWorkToDraft && currentBook.chapters.length < targetChapters) planMode = 'continue';

      if (planMode) {
        setRunStep({ current: planMode === 'fill' ? 'Completing missing chapter plans' : planMode === 'continue' ? 'Planning the next story arc' : 'Building the initial outline', completed: 0, total: 1 });
        addProgress(planMode === 'fill' ? 'Completing missing chapter plans without changing existing text…' : planMode === 'continue' ? 'Planning the next story arc after the drafted chapters…' : 'Building the initial chapter outline from your book brief…');
        const planningPrompt = buildPlanningPrompt(currentBook, profile.brief, planMode);
        const plan = await requestPlan(planningPrompt);
        if (stopRequested.current) {
          setRunStatus(getRequestedStopMode() === 'cancel' ? 'cancelled' : 'paused');
          setRunStep({ current: getRequestedStopMode() === 'cancel' ? 'Cancelled; generated result discarded' : 'Paused; generated result discarded', completed: 0, total: 1 });
          setReport(getRequestedStopMode() === 'cancel' ? 'AI Author cancelled after the current request. Its unfinished result was discarded; existing queue items and manuscript text are unchanged.' : 'AI Author paused after the current request. Its unfinished result was discarded; existing queue items and manuscript text are unchanged.');
          setLastRunAt(new Date().toISOString());
          return;
        }
        const questions = Array.isArray(plan.requiredInput) ? plan.requiredInput.map((item) => String(item).trim()).filter(Boolean) : [];
        if (questions.length) {
          setRequiredInput(questions);
          setRunStatus('paused');
          setRunStep({ current: 'Waiting for author input', completed: 0, total: 1 });
          setReport(plan.assessment || 'The AI Author needs a few decisions before it can continue. Answer the questions below in the Author Brief, then resume.');
          return;
        }
        const aiRunId = addAIRun({ provider: 'gemini', model: aiSettings.geminiModel, role: 'dev_editor', prompt: planningPrompt, output: JSON.stringify(plan), applied: false });
        const planCount = queueOutlineForReview(plan, planMode, 'gemini', aiSettings.geminiModel, aiRunId);
        setReport(`${planCount} chapter plan${planCount === 1 ? '' : 's'} queued for review. Approve the outline below before AI Author drafts from it.`);
        addProgress(`${planCount} chapter plan${planCount === 1 ? '' : 's'} waiting for review.`);
        setRunStep({ current: 'Outline ready for your review', completed: 1, total: 1 });
        setRunStatus('complete');
        setLastRunAt(new Date().toISOString());
        return;
      }

      const draftableChapterCount = currentBook.chapters.filter((chapter) => chapter.synopsis.trim()
        && countWords(chapter.content) < Math.max(250, chapter.targetWords * 0.72)
        && !(currentBook.aiAuthorReviewItems || []).some((item) => item.status === 'pending' && item.kind === 'chapter_draft' && item.chapterId === chapter.id)).length;
      const plannedDraftCount = Math.min(profile.chaptersPerPass, draftableChapterCount);
      setRunStep({ current: plannedDraftCount ? 'Preparing planned chapter drafts' : 'No eligible chapter drafts in this pass', completed: 0, total: plannedDraftCount });
      for (let index = 0; index < plannedDraftCount; index += 1) {
        if (stopRequested.current) break;
        currentBook = getLatestBook();
        const nextChapter = currentBook.chapters.find((chapter) => {
          if (!chapter.synopsis.trim()) return false;
          if ((currentBook.aiAuthorReviewItems || []).some((item) => item.status === 'pending' && item.kind === 'chapter_draft' && item.chapterId === chapter.id)) return false;
          const words = countWords(chapter.content);
          return words < Math.max(250, chapter.targetWords * 0.72);
        });
        if (!nextChapter) break;
        const existingWords = countWords(nextChapter.content);
        const remainingWords = Math.max(500, nextChapter.targetWords - existingWords);
        setRunStep({ current: `${existingWords ? 'Continuing' : 'Drafting'} Chapter ${nextChapter.number}: ${nextChapter.title}`, completed: index, total: plannedDraftCount });
        addProgress(`${existingWords ? 'Continuing' : 'Drafting'} Chapter ${nextChapter.number}: ${nextChapter.title}…`);
        const prompt = [
          `Write the next complete chapter draft for “${currentBook.title}”, using its established manuscript and story canon as your primary authority.`,
          `Chapter ${nextChapter.number}: “${nextChapter.title}”. Planned synopsis: ${nextChapter.synopsis}`,
          `Timeline: ${nextChapter.timelineLabel}. Target: approximately ${Math.min(5000, remainingWords)} new words.`,
          existingWords
            ? `This chapter already contains ${existingWords} words. Continue from its final sentence without repeating any existing text. Continue the exact POV, tense, voice, and scene situation.`
            : 'This chapter has no prose yet. Begin in scene, establish the POV and immediate desire, and advance the synopsis through causally connected beats.',
          'Return only the manuscript prose. No heading, analysis, outline, or note to the author. Respect all established facts; do not resolve future planned story turns early.',
          `AUTHOR DIRECTION:\n${profile.brief || currentBook.metadata.logline || 'Follow the existing book canon.'}`,
        ].join('\n\n');
        const result = await runAITask({
          role: 'coauthor',
          prompt,
          book: currentBook,
          chapter: nextChapter,
          settings: aiSettings,
          forceProvider: proseProvider,
          forceModel: proseProvider === 'gemini' ? aiSettings.geminiModel : undefined,
        });
        if (stopRequested.current) break;
        if (!result.isLiveApi) {
          throw new Error('AI Author could not reach a live writing model. Configure an AI provider in Settings → AI Hub, then resume.');
        }
        const cleanDraft = result.text.split('\n—\n*Offline Studio Note')[0].trim();
        if (!cleanDraft || cleanDraft.startsWith('⚠️')) throw new Error('The writing model did not return a usable chapter draft. No text was saved.');
        const aiRunId = addAIRun({
          provider: result.providerUsed,
          model: result.modelUsed,
          role: 'coauthor',
          chapterId: nextChapter.id,
          prompt,
          output: cleanDraft,
          applied: false,
        });
        const latestAfterGeneration = getLatestBook();
        const review: AIAuthorReviewItem = {
          id: `author-draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          kind: 'chapter_draft',
          status: 'pending',
          title: `${existingWords ? 'Continue' : 'Draft'} Chapter ${nextChapter.number}: ${nextChapter.title}`,
          summary: `${countWords(cleanDraft).toLocaleString()} words prepared for review; the manuscript is unchanged until approval.`,
          createdAt: new Date().toISOString(),
          provider: result.providerUsed,
          model: result.modelUsed,
          aiRunId,
          chapterId: nextChapter.id,
          chapterNumber: nextChapter.number,
          baseContentHash: contentFingerprint(nextChapter.content),
          draftText: cleanDraft,
        };
        updateBook(book.id, { aiAuthorReviewItems: [...(latestAfterGeneration.aiAuthorReviewItems || []), review] });
        addProgress(`${countWords(cleanDraft).toLocaleString()} words for Chapter ${nextChapter.number} queued for review.`);
        setRunStep({ current: `Chapter ${nextChapter.number} draft ready for review`, completed: index + 1, total: plannedDraftCount });
      }

      if (!stopRequested.current) {
        const finalBook = getLatestBook();
        const pendingReviews = (finalBook.aiAuthorReviewItems || []).filter((item) => item.status === 'pending');
        const next = finalBook.chapters.find((chapter) => chapter.synopsis.trim()
          && countWords(chapter.content) < Math.max(250, chapter.targetWords * 0.72)
          && !pendingReviews.some((item) => item.kind === 'chapter_draft' && item.chapterId === chapter.id));
        const total = finalBook.chapters.reduce((sum, chapter) => sum + countWords(chapter.content), 0);
        setRunStatus('complete');
        setRunStep((current) => ({ ...current, current: 'Pass complete' }));
        setReport(pendingReviews.length
          ? `Pass complete. ${pendingReviews.length} AI Author change${pendingReviews.length === 1 ? '' : 's'} are waiting for your review; nothing has been added to the manuscript yet.`
          : next
            ? `Pass complete. ${next.title} is next in the authoring queue. ${total.toLocaleString()} manuscript words are currently on the page.`
            : total >= finalBook.targetTotalWords
              ? `The manuscript has reached its ${finalBook.targetTotalWords.toLocaleString()}-word target. Review the draft and tell AI Author what to revise next.`
              : 'Pass complete. All currently planned chapters are drafted; AI Author will plan the next story arc on the next pass.');
      } else {
        const wasCancelled = getRequestedStopMode() === 'cancel';
        setRunStatus(wasCancelled ? 'cancelled' : 'paused');
        setRunStep((current) => ({ ...current, current: wasCancelled ? 'Cancelled' : 'Paused' }));
        setReport(wasCancelled
          ? 'AI Author cancelled after the current request. Completed queue items remain available; the current unfinished result was discarded.'
          : 'AI Author paused after the current request. Completed queue items remain available; the current unfinished result was discarded.');
      }
      setLastRunAt(new Date().toISOString());
    } catch (error) {
      setRunStatus('error');
      setRunStep((current) => ({ ...current, current: 'Run failed; retry is available' }));
      setReport(error instanceof Error ? error.message : 'AI Author stopped because an unexpected error occurred.');
      setLastRunAt(new Date().toISOString());
    } finally {
      setRunning(false);
      if (stopRequested.current) updateProfile({ enabled: false });
      setStopRequest(null);
    }
  };

  const handleActivate = async () => {
    if (!profile.authorized) {
      setReport('Please authorize chapter planning and drafting before activating AI Author.');
      return;
    }
    updateProfile({ enabled: true });
    await runAuthoringPass();
  };

  const requestRunStop = (mode: 'pause' | 'cancel') => {
    if (!running) return;
    stopRequested.current = true;
    stopMode.current = mode;
    setStopRequest(mode);
    setReport(mode === 'cancel'
      ? 'Cancellation requested. The current provider request cannot be interrupted, but its unfinished result will be discarded when it returns.'
      : 'Pause requested. The current provider request cannot be interrupted, but its unfinished result will be discarded when it returns.');
  };

  const openChapterInBinder = (chapterId: string) => {
    selectChapter(chapterId);
    setActiveNav('manuscript');
  };

  const toggleReviewExpanded = (itemId: string) => {
    setExpandedReviewIds((current) => current.includes(itemId)
      ? current.filter((id) => id !== itemId)
      : [...current, itemId]);
  };

  return (
    <div className="p-5 lg:p-8 max-w-[1440px] mx-auto space-y-6 animate-fade-in">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <SectionEyebrow>Dedicated Autonomous Writing Control Room</SectionEyebrow>
          <h1 className="mt-1 flex items-center gap-3 font-display text-4xl font-semibold text-ink"><Bot className="h-8 w-8 text-accent" /> AI Author</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">Give the author a brief, activate it, and let it develop the outline and write forward from your book’s existing canon. It will pause and tell you when a decision or setup is genuinely required.</p>
        </div>
        <Badge variant={runStatus === 'error' ? 'danger' : running ? 'sage' : 'outline'}><span className={`h-2 w-2 rounded-full ${runStatus === 'error' ? 'bg-danger' : running ? 'bg-sage animate-pulse' : 'bg-ink-muted'}`} />{running ? 'AI Author Running' : runStatus === 'paused' ? 'Paused' : runStatus === 'cancelled' ? 'Cancelled' : runStatus === 'error' ? 'Needs retry' : profile.enabled ? 'Ready for next pass' : 'Inactive'}</Badge>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 space-y-5">
          <Panel className="p-5 lg:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <SectionEyebrow>Author’s Direction</SectionEyebrow>
                <h2 className="mt-1 font-display text-2xl font-semibold text-ink">Set the creative brief</h2>
                <p className="mt-1 text-xs text-ink-muted">This guides AI Author while your manuscript and story bible remain canon. New outlines and prose are staged for review; approval is required before they enter the manuscript.</p>
              </div>
              <BookOpen className="h-5 w-5 shrink-0 text-accent" />
            </div>
            <textarea
              rows={5}
              value={profile.brief}
              onChange={(event) => updateProfile({ brief: event.target.value })}
              placeholder="What story should this book become? Add premise, themes, boundaries, intended ending, or anything the AI must not change…"
              className="w-full resize-y rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs text-ink-secondary">
                Chapters to draft per pass
                <select value={profile.chaptersPerPass} onChange={(event) => updateProfile({ chaptersPerPass: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink">
                  <option value={1}>1 chapter (careful)</option>
                  <option value={2}>2 chapters</option>
                  <option value={3}>3 chapters (fast)</option>
                </select>
              </label>
              <div className="rounded-xl border border-line bg-subtle/60 p-3 text-[11px] leading-relaxed text-ink-secondary">
                <div className="flex items-center gap-1.5 font-semibold text-ink"><ShieldCheck className="h-3.5 w-3.5 text-sage" /> Protected by default</div>
                AI Author cannot write directly into the manuscript. Plans and draft text stay in the review queue until you approve each change.
              </div>
            </div>
            <label className="flex items-start gap-2 rounded-xl border border-line bg-canvas p-3 text-xs leading-relaxed text-ink-secondary">
              <input type="checkbox" checked={profile.authorized} onChange={(event) => updateProfile({ authorized: event.target.checked })} className="mt-0.5 rounded accent-[var(--accent)]" />
              <span>I authorize AI Author to prepare chapter plans and new or continuing chapter drafts for review. It will not change manuscript text until a reviewer approves each change.</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {!profile.enabled ? (
                <Button size="md" variant="primary" onClick={() => void handleActivate()} disabled={running || !profile.authorized}>
                  {runStatus === 'paused' || runStatus === 'cancelled' || runStatus === 'error' ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {runStatus === 'paused' ? 'Resume authoring' : runStatus === 'error' ? 'Retry last pass' : runStatus === 'cancelled' ? 'Run again' : 'Activate & Run First Pass'}
                </Button>
              ) : (
                <>
                  <Button size="md" variant="primary" onClick={() => void runAuthoringPass()} disabled={running || !profile.authorized}>
                    {running ? <LoaderCircle className="h-4 w-4 animate-spin" /> : runStatus === 'error' ? <RotateCcw className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                    {running ? 'Authoring…' : runStatus === 'paused' ? 'Resume authoring' : runStatus === 'error' ? 'Retry last pass' : 'Run Next Pass'}
                  </Button>
                  <Button size="md" variant="outline" onClick={() => requestRunStop('pause')} disabled={!running || Boolean(stopRequest)}>
                    <Pause className="h-4 w-4" /> {stopRequest === 'pause' ? 'Pausing…' : 'Pause'}
                  </Button>
                  <Button size="md" variant="danger" onClick={() => requestRunStop('cancel')} disabled={!running || Boolean(stopRequest)}>
                    <Square className="h-3.5 w-3.5" /> {stopRequest === 'cancel' ? 'Cancelling…' : 'Cancel run'}
                  </Button>
                  {!running && <button onClick={() => updateProfile({ enabled: false })} className="px-2 py-2 text-xs text-ink-muted hover:text-ink">Deactivate</button>}
                </>
              )}
              <Button size="md" variant="ghost" onClick={() => setActiveNav('settings')}><Settings className="h-4 w-4" /> AI settings</Button>
            </div>
          </Panel>

          {localRequirements.length > 0 && (
            <Panel className="border-brass/40 bg-brass-soft/25 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink"><CircleAlert className="h-4 w-4 text-brass" /> What AI Author needs from you</div>
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-ink-secondary">{localRequirements.map((item) => <li key={item}>{item}</li>)}</ul>
            </Panel>
          )}
          {requiredInput.length > 0 && (
            <Panel className="border-brass/40 bg-brass-soft/25 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink"><CircleAlert className="h-4 w-4 text-brass" /> Author decision needed</div>
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-ink-secondary">{requiredInput.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
              <p className="mt-2 text-[11px] text-ink-muted">Answer in Author’s Direction, then run the next pass. The AI will use its own judgment for non-blocking details.</p>
            </Panel>
          )}
        </div>

        <div className="xl:col-span-5 space-y-5">
          <Panel className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div><SectionEyebrow>Book State</SectionEyebrow><h2 className="mt-1 font-display text-xl font-semibold text-ink">Authoring queue</h2></div>
              <Target className="h-5 w-5 text-accent" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-canvas p-3"><div className="text-[10px] uppercase tracking-wide text-ink-muted">Words</div><div className="mt-1 text-lg font-semibold text-ink">{totalWords.toLocaleString()}</div><div className="text-[10px] text-ink-muted">of {book.targetTotalWords.toLocaleString()}</div></div>
              <div className="rounded-xl bg-canvas p-3"><div className="text-[10px] uppercase tracking-wide text-ink-muted">Planned</div><div className="mt-1 text-lg font-semibold text-ink">{plannedCount}</div><div className="text-[10px] text-ink-muted">chapters</div></div>
              <div className="rounded-xl bg-canvas p-3"><div className="text-[10px] uppercase tracking-wide text-ink-muted">Drafted</div><div className="mt-1 text-lg font-semibold text-ink">{draftedCount}</div><div className="text-[10px] text-ink-muted">of ~{targetChapterCount}</div></div>
            </div>
            {(running || runStatus !== 'idle' || progress.length > 0) && <div className="rounded-xl border border-line bg-subtle/60 p-3" role="status" aria-live="polite">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Pass progress</div>
                <Badge variant={running ? 'accent' : runStatus === 'error' ? 'danger' : runStatus === 'complete' ? 'sage' : 'outline'}>{running ? 'In progress' : runStatus}</Badge>
              </div>
              <p className="mt-1 text-xs font-medium text-ink">{runStep.current || 'Ready for a pass'}</p>
              {runStep.total > 0 && <>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Authoring pass progress" aria-valuemin={0} aria-valuemax={runStep.total} aria-valuenow={Math.min(runStep.completed, runStep.total)}>
                  <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, Math.round((runStep.completed / runStep.total) * 100))}%` }} />
                </div>
                <div className="mt-1 flex justify-between text-[10px] text-ink-muted"><span>{runStep.completed} of {runStep.total} steps complete</span><span>{Math.max(0, runStep.total - runStep.completed)} remaining</span></div>
              </>}
              {stopRequest && <p className="mt-1 text-[10px] text-brass">{stopRequest === 'cancel' ? 'Cancellation' : 'Pause'} requested; waiting for the current AI request to finish.</p>}
            </div>}
            <div className="space-y-2">
              {book.chapters.slice(0, 8).map((chapter) => {
                const words = countWords(chapter.content);
                const done = words >= Math.max(250, chapter.targetWords * 0.72);
                const pendingDraft = pendingAuthorReviews.some((item) => item.kind === 'chapter_draft' && item.chapterId === chapter.id);
                const chapterState = pendingDraft ? 'Draft ready to review' : done ? 'Drafted' : chapter.synopsis ? `${words} words · in progress` : 'Needs outline';
                return <button key={chapter.id} onClick={() => openChapterInBinder(chapter.id)} className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-xs hover:bg-subtle" title={`Open Chapter ${chapter.number} in Manuscript Binder`}><CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${done ? 'text-sage' : pendingDraft ? 'text-accent' : chapter.synopsis ? 'text-brass' : 'text-ink-muted'}`} /><span className="min-w-0 flex-1 truncate text-ink-secondary">Ch. {chapter.number}: {chapter.title}</span><span className={`text-[10px] ${pendingDraft ? 'font-medium text-accent' : 'text-ink-muted'}`}>{chapterState}</span><ExternalLink className="h-3 w-3 shrink-0 text-ink-muted" /></button>;
              })}
              {book.chapters.length > 8 && <div className="text-[10px] text-ink-muted">+ {book.chapters.length - 8} more chapters</div>}
              {!book.chapters.length && <p className="text-xs text-ink-muted">The first authoring pass will plan chapters from your brief.</p>}
            </div>
            <Button variant="outline" size="sm" onClick={() => setActiveNav('manuscript')} className="w-full justify-center"><ArrowRight className="h-3.5 w-3.5" /> Open Manuscript Binder</Button>
          </Panel>

          <Panel className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <SectionEyebrow>Book Review Queue</SectionEyebrow>
                <h2 className="mt-1 font-display text-xl font-semibold text-ink">Approve AI Author changes</h2>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">Review proposed outlines and chapter prose here. Approval applies an outline to the book or pushes prose into the manuscript; rejection leaves the book unchanged.</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={pendingAuthorReviews.length ? 'brass' : 'sage'}>{pendingAuthorReviews.length} pending</Badge>
                <Button size="sm" variant="outline" onClick={clearAuthorReviewQueue} disabled={!authorReviewItems.length} title={authorReviewItems.length ? 'Remove all queue entries, including approved and rejected history; applied changes will remain' : 'The review queue is empty'}>
                  <Trash2 className="h-3 w-3" /> Clear queue
                </Button>
              </div>
            </div>
            {!!authorReviewItems.length && <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <div className="flex gap-1 rounded-lg bg-subtle p-1" role="group" aria-label="Filter author review queue">
                {([['all', 'All', authorReviewItems.length], ['pending', 'Pending', pendingAuthorReviews.length], ['reviewed', 'Reviewed', reviewedAuthorItems.length]] as const).map(([filter, label, count]) => <button key={filter} onClick={() => setReviewQueueFilter(filter)} aria-pressed={reviewQueueFilter === filter} className={`rounded-md px-2.5 py-1 text-[10px] font-medium ${reviewQueueFilter === filter ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{label} <span className="opacity-70">{count}</span></button>)}
              </div>
              <div className="ml-auto flex gap-1.5">
                {pendingAuthorReviews.length > 0 && <Button size="sm" variant="ghost" onClick={() => setExpandedReviewIds(pendingAuthorReviews.map((item) => item.id))}>Open pending</Button>}
                {expandedReviewIds.length > 0 && <Button size="sm" variant="ghost" onClick={() => setExpandedReviewIds([])}>Close all</Button>}
              </div>
            </div>}
            {!authorReviewItems.length && <p className="rounded-lg bg-canvas p-3 text-xs text-ink-muted">No AI Author submissions yet. Run a pass to prepare an outline or draft for review.</p>}
            {authorReviewItems.length > 0 && !visibleAuthorReviewItems.length && <p className="rounded-lg bg-canvas p-3 text-xs text-ink-muted">No {reviewQueueFilter} queue items.</p>}
            <div className="space-y-2">
              {visibleAuthorReviewItems.slice().reverse().map((item) => (
                <div key={item.id} className={`rounded-xl border p-3 ${item.status === 'pending' ? 'border-line bg-canvas' : 'border-line/60 bg-subtle/50 opacity-80'}`}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-ink">{item.title}</span>
                    <Badge variant={item.status === 'pending' ? 'brass' : item.status === 'approved' ? 'sage' : 'outline'}>{item.status}</Badge>
                    <Badge variant="outline">{item.kind === 'outline' ? 'Outline' : 'Chapter draft'}</Badge>
                    {item.chapterNumber && <Badge variant="outline">Ch. {item.chapterNumber}</Badge>}
                  </div>
                  <p className="mt-1 text-[10px] leading-relaxed text-ink-secondary">{item.summary}</p>
                  <div className="mt-1 text-[9px] text-ink-muted">{new Date(item.createdAt).toLocaleString()}{item.provider ? ` · ${item.provider}` : ''}{item.model ? ` · ${item.model}` : ''}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="ghost" aria-expanded={expandedReviewIds.includes(item.id)} onClick={() => toggleReviewExpanded(item.id)}>
                      {expandedReviewIds.includes(item.id) ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      {expandedReviewIds.includes(item.id) ? 'Hide full result' : 'Open full result'}
                    </Button>
                    {item.kind === 'chapter_draft' && item.chapterId && <Button size="sm" variant="ghost" onClick={() => openChapterInBinder(item.chapterId!)}><ExternalLink className="h-3 w-3" /> Open target chapter</Button>}
                    {item.status !== 'pending' && item.reviewedAt && <span className="text-[9px] text-ink-muted">Reviewed {new Date(item.reviewedAt).toLocaleString()}</span>}
                  </div>
                  {expandedReviewIds.includes(item.id) && (item.kind === 'outline' ? (
                    <div className="mt-2 space-y-2">
                      {item.proposedChapters?.map((chapter) => <div key={`${item.id}-${chapter.number}`} className="rounded-lg bg-subtle/70 p-2.5">
                        <div className="text-[11px] font-semibold text-ink">Chapter {chapter.number}: {chapter.title}</div>
                        <p className="mt-1 whitespace-pre-wrap text-[10px] leading-relaxed text-ink-secondary">{chapter.synopsis}</p>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[9px] text-ink-muted"><span>{chapter.timelineLabel || 'Unscheduled'} · {chapter.targetWords || 3200} target words</span><span>Tension {chapter.tensionScore ?? '—'}/10</span></div>
                      </div>)}
                      {!item.proposedChapters?.length && <p className="rounded-lg bg-subtle/70 p-2.5 text-[10px] text-ink-muted">Outline details are not available for this legacy queue item.</p>}
                    </div>
                  ) : item.draftText ? <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-subtle/70 p-3 text-[10px] leading-relaxed text-ink-secondary">{item.draftText}</pre> : <p className="mt-2 rounded-lg bg-subtle/70 p-2.5 text-[10px] text-ink-muted">Draft text is not available for this legacy queue item. Open its chapter in the Manuscript Binder to inspect saved prose.</p>)}
                  {item.status === 'pending' && <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button size="sm" variant="primary" onClick={() => setAuthorReviewState(item.id, 'approved')}><Check className="h-3 w-3" /> {item.kind === 'outline' ? 'Approve & add outline' : 'Approve & push to manuscript'}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setAuthorReviewState(item.id, 'rejected')}><X className="h-3 w-3" /> Reject</Button>
                  </div>}
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <SectionEyebrow>Authoring Status</SectionEyebrow>
                <h2 className="mt-1 font-display text-xl font-semibold text-ink">Book health check</h2>
                <p className="mt-1 text-[11px] text-ink-muted">Live progress indicators plus an AI review for continuity, structure, pacing, and story consistency.</p>
              </div>
              <Button size="sm" variant="primary" onClick={() => void runBookHealthCheck()} disabled={auditRunning || running}>
                {auditRunning ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : audit ? <RefreshCw className="h-3.5 w-3.5" /> : <ClipboardCheck className="h-3.5 w-3.5" />}
                {auditRunning ? 'Checking…' : audit ? 'Refresh check' : 'Check book'}
              </Button>
            </div>
            {auditError && !correctionComposerOpen && <div className="rounded-lg border border-danger/30 bg-danger-soft/30 p-2.5 text-[11px] text-danger">{auditError}</div>}
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Workspace checks</div>
              <Badge variant={localChecks.some((check) => check.status === 'blocked') ? 'danger' : localChecks.some((check) => check.status === 'needs_attention') ? 'brass' : 'sage'}>
                {localChecks.filter((check) => check.status === 'on_track').length}/{localChecks.length} on track
              </Badge>
            </div>
            <div className="space-y-2">
              {localChecks.map((check) => (
                <div key={check.id} className="flex items-start gap-2 rounded-lg bg-canvas p-2.5">
                  <CheckCircle2 className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${check.status === 'on_track' ? 'text-sage' : check.status === 'blocked' ? 'text-danger' : 'text-brass'}`} />
                  <div className="min-w-0 flex-1"><div className="text-xs font-medium text-ink">{check.label}</div><div className="mt-0.5 text-[10px] leading-relaxed text-ink-muted">{check.detail}</div></div>
                  <Badge variant={checkTone(check.status)}>{checkLabel(check.status)}</Badge>
                </div>
              ))}
            </div>
            {audit && (
              <div className="border-t border-line pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">AI editorial statuses · {providerLabel}</div>
                  <Badge variant={checkTone(audit.status)}>{checkLabel(audit.status)}</Badge>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{audit.summary}</p>
                <div className="mt-3 space-y-2">
                  {audit.checks.map((check) => (
                    <div key={check.id} className="flex items-start gap-2">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${check.status === 'on_track' ? 'bg-sage' : check.status === 'blocked' ? 'bg-danger' : 'bg-brass'}`} />
                      <div className="min-w-0 flex-1"><div className="text-xs font-medium text-ink">{check.label}</div><p className="text-[10px] leading-relaxed text-ink-muted">{check.detail}</p></div>
                      <Badge variant={checkTone(check.status)}>{checkLabel(check.status)}</Badge>
                    </div>
                  ))}
                </div>
                <div className="mt-2 text-[10px] text-ink-muted">Checked {new Date(audit.checkedAt).toLocaleString()}</div>
              </div>
            )}
          </Panel>

          <Panel className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <SectionEyebrow>World Codex & Story Bible</SectionEyebrow>
                <h2 className="mt-1 font-display text-xl font-semibold text-ink">Review canon proposals</h2>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">Ask AI to develop or refine characters, Codex entries, plot threads, story beats, and book metadata. Suggestions never change your canon until you authorize and approve each one.</p>
              </div>
              <Button size="sm" variant="primary" onClick={() => void runCanonWorkshop()} disabled={canonRunning || running}>
                {canonRunning ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {canonRunning ? 'Preparing…' : canonReview ? 'Refresh proposals' : 'Suggest story-bible edits'}
              </Button>
            </div>
            <label className="block text-[10px] font-medium text-ink-secondary">What would you like AI to work on? <span className="font-normal text-ink-muted">(optional)</span>
              <textarea rows={2} value={canonInstruction} onChange={(event) => setCanonInstruction(event.target.value)} placeholder="e.g. Add a rival faction tied to the river trade, deepen Mara’s character arc, or update the magic system's limitations…" className="mt-1 w-full resize-y rounded-lg border border-line bg-canvas px-2.5 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-muted" />
            </label>
            <label className="flex items-start gap-2 rounded-lg border border-line bg-canvas p-3 text-[11px] leading-relaxed text-ink-secondary">
              <input type="checkbox" checked={profile.canonAuthorized} onChange={(event) => { updateProfile({ canonAuthorized: event.target.checked }); setCanonError(''); }} className="mt-0.5 rounded accent-[var(--accent)]" />
              <span><strong className="text-ink">Authorize canon changes.</strong> This enables the per-proposal approval buttons below; it does not automatically apply suggestions. You can revoke this permission at any time.</span>
            </label>
            {canonError && <div className="rounded-lg border border-danger/30 bg-danger-soft/30 p-2.5 text-[11px] text-danger">{canonError}</div>}
            {!canonReview && <p className="rounded-lg bg-canvas p-3 text-xs leading-relaxed text-ink-muted">No story-bible review yet. Generate proposals to explore additions and edits; existing material is included as context to help avoid contradictions.</p>}
            {canonReview && <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <p className="min-w-0 flex-1 text-xs leading-relaxed text-ink-secondary">{canonReview.summary}</p>
                <Badge variant={pendingCanonProposals.length ? 'brass' : 'sage'}>{pendingCanonProposals.length} pending</Badge>
              </div>
              <div className="text-[10px] text-ink-muted">Generated {new Date(canonReview.generatedAt).toLocaleString()} · {canonReview.provider} · {canonReview.model}</div>
              <div className="space-y-2">
                {canonReview.proposals.map((proposal) => (
                  <div key={proposal.id} className={`rounded-xl border p-3 ${proposal.state === 'pending' ? 'border-line bg-canvas' : 'border-line/60 bg-subtle/50 opacity-75'}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-ink">{proposal.title}</span>
                      <Badge variant={proposal.operation === 'delete' ? 'danger' : proposal.operation === 'create' ? 'sage' : 'brass'}>{proposal.operation}</Badge>
                      <Badge variant="outline">{proposal.entity.replace('_', ' ')}</Badge>
                      {proposal.targetName && <Badge variant="outline">{proposal.targetName}</Badge>}
                      <span className="ml-auto text-[9px] uppercase tracking-wide text-ink-muted">{proposal.state}</span>
                    </div>
                    {proposal.rationale && <p className="mt-1 text-[10px] leading-relaxed text-ink-secondary">{proposal.rationale}</p>}
                    {proposal.state === 'pending' && <details className="mt-2">
                      <summary className="cursor-pointer text-[10px] text-accent">Preview proposed fields</summary>
                      <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-subtle p-2 text-[9px] leading-relaxed text-ink-secondary">{JSON.stringify(proposal.data, null, 2).slice(0, 5000)}</pre>
                    </details>}
                    {proposal.state === 'pending' && <div className="mt-2 flex flex-wrap gap-1.5">
                      <Button size="sm" variant="primary" disabled={!profile.canonAuthorized} onClick={() => applyCanonProposal(proposal)}><Check className="h-3 w-3" /> Approve & apply</Button>
                      <Button size="sm" variant="ghost" onClick={() => setCanonProposalState(proposal.id, 'dismissed')}><X className="h-3 w-3" /> Dismiss</Button>
                    </div>}
                  </div>
                ))}
              </div>
            </>}
          </Panel>

          <Panel className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <SectionEyebrow>Next Steps</SectionEyebrow>
                <h2 className="mt-1 font-display text-xl font-semibold text-ink">Suggested actions</h2>
                <p className="mt-1 text-[11px] text-ink-muted">Resolve an action to generate a focused chapter fix. Review the proposed passage and accept it before it is saved.</p>
              </div>
              <div className="flex items-center gap-2">
                {audit && <Badge variant={openActions.length ? 'brass' : 'sage'}>{openActions.length} open</Badge>}
                <button onClick={() => { setSelectedActionId('manual'); setCorrectionInstruction(''); setCorrectionExcerpt(''); setCorrectionPreview(null); }} className="text-[10px] font-medium text-accent hover:underline">New correction</button>
              </div>
            </div>
            {!audit && <p className="rounded-lg bg-canvas p-3 text-xs leading-relaxed text-ink-muted">Run a book health check to generate prioritized actions. You can also start a targeted correction here at any time.</p>}
            {audit && !audit.actions.length && <p className="rounded-lg bg-canvas p-3 text-xs text-ink-muted">No recommendations yet. Refresh the check after adding more book material.</p>}
            <div className="space-y-2">
              {audit?.actions.map((action) => {
                const actionChapter = action.chapterNumber ? book.chapters.find((chapter) => chapter.number === action.chapterNumber) : undefined;
                return (
                  <div key={action.id} className={`rounded-xl border p-3 ${action.state === 'open' ? 'border-line bg-canvas' : 'border-line/60 bg-subtle/50 opacity-75'}`}>
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs font-semibold text-ink">{action.title}</span><Badge variant={action.priority === 'high' ? 'danger' : action.priority === 'medium' ? 'brass' : 'outline'}>{action.priority}</Badge>{action.chapterNumber && <Badge variant="outline">Ch. {action.chapterNumber}</Badge>}</div>
                        <p className="mt-1 text-[10px] leading-relaxed text-ink-secondary">{action.description}</p>
                        <div className="mt-1 text-[9px] uppercase tracking-wide text-ink-muted">{action.category} · {action.state}</div>
                      </div>
                    </div>
                    {action.state === 'open' && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {actionChapter && <Button size="sm" variant="ghost" onClick={() => { selectChapter(actionChapter.id); setActiveNav('manuscript'); }}><ArrowRight className="h-3 w-3" /> Open chapter</Button>}
                        <Button size="sm" variant="ghost" onClick={() => {
                          const direction = `${action.title}: ${action.description}`;
                          updateProfile({ brief: [profile.brief.trim(), direction].filter(Boolean).join('\n\n') });
                          updateActionState(action.id, 'done');
                          pushToast('Suggestion added to the author direction and marked done.', 'success');
                        }}><Check className="h-3 w-3" /> Add to direction</Button>
                        <Button size="sm" variant="outline" disabled={correctionRunning} onClick={() => {
                          setSelectedActionId(action.id);
                          setCorrectionInstruction(`${action.title}. ${action.description}`);
                          setCorrectionExcerpt('');
                          setCorrectionPreview(null);
                          if (actionChapter) setCorrectionChapterId(actionChapter.id);
                          void prepareCorrection(action, true);
                        }}><Wand2 className="h-3 w-3" /> {correctionRunning && selectedActionId === action.id ? 'Resolving…' : 'Resolve with AI'}</Button>
                        <button title="Mark done" onClick={() => updateActionState(action.id, 'done')} className="rounded-md p-1.5 text-sage hover:bg-sage-soft"><Check className="h-3.5 w-3.5" /></button>
                        <button title="Dismiss" onClick={() => updateActionState(action.id, 'dismissed')} className="rounded-md p-1.5 text-ink-muted hover:bg-subtle"><X className="h-3.5 w-3.5" /></button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>

          {correctionComposerOpen && (
            <Panel className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div><SectionEyebrow>Correction Desk</SectionEyebrow><h2 className="mt-1 flex items-center gap-2 font-display text-xl font-semibold text-ink"><Wand2 className="h-4 w-4 text-accent" /> Targeted revision</h2><p className="mt-1 text-[11px] leading-relaxed text-ink-muted">AI changes only the exact passage you supply. Review the preview first; accepting creates a restorable chapter snapshot.</p></div>
                <button onClick={() => { setSelectedActionId(''); setCorrectionPreview(null); }} title="Close correction panel" className="rounded-md p-1 text-ink-muted hover:bg-subtle"><X className="h-3.5 w-3.5" /></button>
              </div>
              {auditError && <div className="rounded-lg border border-danger/30 bg-danger-soft/30 p-2.5 text-[11px] text-danger">{auditError}</div>}
              <label className="block text-[10px] font-medium text-ink-secondary">Chapter
                <select value={correctionChapterId} onChange={(event) => setCorrectionChapterId(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-canvas px-2.5 py-2 text-xs text-ink">
                  {book.chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>Ch. {chapter.number} · {chapter.title}</option>)}
                </select>
              </label>
              <label className="block text-[10px] font-medium text-ink-secondary">What should improve?
                <textarea rows={2} value={correctionInstruction} onChange={(event) => setCorrectionInstruction(event.target.value)} placeholder="e.g. Make the character's decision clearer without explaining their feelings…" className="mt-1 w-full resize-y rounded-lg border border-line bg-canvas px-2.5 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-muted" />
              </label>
              <label className="block text-[10px] font-medium text-ink-secondary">Exact passage to revise (max 1,800 characters)
                <textarea rows={4} value={correctionExcerpt} onChange={(event) => setCorrectionExcerpt(event.target.value)} placeholder="Paste a unique excerpt from the selected chapter. AI Author won't replace text outside this selection." className="mt-1 w-full resize-y rounded-lg border border-line bg-canvas px-2.5 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-muted" />
              </label>
              <Button size="sm" variant="primary" onClick={() => void prepareCorrection(selectedAction)} disabled={correctionRunning || !book.chapters.length}>
                {correctionRunning ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {correctionRunning ? 'Preparing preview…' : 'Generate correction preview'}
              </Button>
              {correctionPreview && (
                <div className="space-y-2 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-ink-muted"><Clock3 className="h-3 w-3" /> {correctionPreview.provider} · {correctionPreview.model} · not applied yet</div>
                  <div className="grid grid-cols-1 gap-2">
                    <div className="rounded-lg bg-canvas p-2.5"><div className="mb-1 text-[9px] font-bold uppercase tracking-wide text-ink-muted">Before</div><p className="whitespace-pre-wrap text-[11px] leading-relaxed text-ink-secondary">{correctionPreview.original}</p></div>
                    <div className="rounded-lg border border-sage/30 bg-sage-soft/20 p-2.5"><div className="mb-1 text-[9px] font-bold uppercase tracking-wide text-sage">Proposed</div><p className="whitespace-pre-wrap text-[11px] leading-relaxed text-ink">{correctionPreview.revised}</p></div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" onClick={applyCorrection}><Check className="h-3.5 w-3.5" /> Accept & save snapshot</Button>
                    <Button size="sm" variant="outline" onClick={() => setCorrectionPreview(null)}><X className="h-3.5 w-3.5" /> Discard preview</Button>
                  </div>
                </div>
              )}
            </Panel>
          )}

          <Panel className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2"><SectionEyebrow>Latest Author Report</SectionEyebrow>{lastRunAt && <span className="text-[10px] text-ink-muted">{new Date(lastRunAt).toLocaleString()}</span>}</div>
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">{report || 'Activate AI Author to receive a book assessment, plan missing story work, and draft the next chapters.'}</p>
            {progress.length > 0 && <div className="space-y-1.5 border-t border-line pt-3">{progress.map((item, index) => <div key={`${index}-${item}`} className="flex items-start gap-2 text-[11px] text-ink-muted"><span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-accent shrink-0" />{item}</div>)}</div>}
          </Panel>

          <Panel className="bg-subtle/50 p-4 text-[11px] leading-relaxed text-ink-muted">
            <strong className="text-ink">How autonomy works:</strong> Gemini plans and develops the outline; your selected Co-Author provider drafts prose. It runs only when you start a pass while this app is open. Pause stops future saves; finished chapters are saved automatically. Your existing prose is never overwritten.
          </Panel>
        </div>
      </div>
    </div>
  );
};
