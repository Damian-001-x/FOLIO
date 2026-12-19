import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Plus,
  ChevronRight,
  ChevronDown,
  Trash2,
  History,
  MessageSquare,
  Sparkles,
  SpellCheck,
  SlidersHorizontal,
  SplitSquareHorizontal,
  Wand2,
  Check,
  X,
  RotateCcw,
  Undo2,
  Redo2,
  AtSign,
  Eye,
  EyeOff,
  GripVertical,
  Feather,
  LayoutGrid,
  ListTree,
  Target,
  GitCompare,
  FilePlus2,
  Volume2,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { HoldToConfirmButton, OriginAwareMenu } from '../ui/TactileMotion';
import { countWords, PIPELINE_STAGES, STAGE_COLOR_MAP } from '../../data/seedData';
import { analyzeReadability, normalizeTypography, runProofreadAudit } from '../../lib/nlp/proofreadEngine';
import { AI_PERSONA_META, runAITask } from '../../lib/ai/aiEngine';
import { computeLineDiff, replaceTextInChapter, SCENE_LABEL_COLORS } from '../../lib/scenes';
import { AIPersonaRole, ChapterStatus } from '../../types';
import { Badge, Button, Modal, SectionEyebrow } from '../ui/Primitives';
import { CorkboardView } from './CorkboardView';
import { OutlinerView } from './OutlinerView';

type InspectorTab = 'meta' | 'review' | 'proof' | 'ai' | 'history';
type StudioViewMode = 'editor' | 'corkboard' | 'outliner';

interface FocusedTextDocument {
  chapterId: string;
  sceneId: string;
}

interface TextEditHistory {
  undo: string[];
  redo: string[];
  current: string;
  lastEditAt: number;
  typingGroupOpen: boolean;
}

export const ManuscriptView: React.FC = () => {
  const book = useActiveBook();
  const activeChapterId = useAppStore((s) => s.activeChapterId);
  const activeSceneId = useAppStore((s) => s.activeSceneId);
  const selectChapter = useAppStore((s) => s.selectChapter);
  const selectScene = useAppStore((s) => s.selectScene);
  const createChapter = useAppStore((s) => s.createChapter);
  const updateChapter = useAppStore((s) => s.updateChapter);
  const deleteChapter = useAppStore((s) => s.deleteChapter);
  const reorderChapter = useAppStore((s) => s.reorderChapter);
  const createScene = useAppStore((s) => s.createScene);
  const updateScene = useAppStore((s) => s.updateScene);
  const deleteScene = useAppStore((s) => s.deleteScene);
  const moveScene = useAppStore((s) => s.moveScene);
  const createSnapshot = useAppStore((s) => s.createSnapshot);
  const restoreSnapshot = useAppStore((s) => s.restoreSnapshot);
  const deleteSnapshot = useAppStore((s) => s.deleteSnapshot);
  const addComment = useAppStore((s) => s.addComment);
  const toggleCommentStatus = useAppStore((s) => s.toggleCommentStatus);
  const addSuggestion = useAppStore((s) => s.addSuggestion);
  const resolveSuggestion = useAppStore((s) => s.resolveSuggestion);
  const ignoreProofIssue = useAppStore((s) => s.ignoreProofIssue);
  const ignoredIds = useAppStore((s) => s.ignoredProofIssueIds);
  const editorPrefs = useAppStore((s) => s.editorPrefs);
  const updateEditorPrefs = useAppStore((s) => s.updateEditorPrefs);
  const resetSessionGoal = useAppStore((s) => s.resetSessionGoal);
  const activeRole = useAppStore((s) => s.activeRole);
  const aiSettings = useAppStore((s) => s.aiSettings);
  const addAIRun = useAppStore((s) => s.addAIRun);
  const pushToast = useAppStore((s) => s.pushToast);
  const focusMode = useAppStore((s) => s.focusMode);

  const [viewMode, setViewMode] = useState<StudioViewMode>('editor');
  const [expandedCh, setExpandedCh] = useState<Record<string, boolean>>({});
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('review');
  const [inspectorOpen, setInspectorOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1536 : true));
  const [splitRefOpen, setSplitRefOpen] = useState(false);
  const [splitRefTarget, setSplitRefTarget] = useState<string>('');
  const [mentionPickerOpen, setMentionPickerOpen] = useState(false);
  const [goalsPopoverOpen, setGoalsPopoverOpen] = useState(false);
  const goalsWrapRef = useRef<HTMLDivElement>(null);
  const mentionWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!goalsPopoverOpen && !mentionPickerOpen) return;
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (goalsPopoverOpen && goalsWrapRef.current && !goalsWrapRef.current.contains(target)) {
        setGoalsPopoverOpen(false);
      }
      if (mentionPickerOpen && mentionWrapRef.current && !mentionWrapRef.current.contains(target)) {
        setMentionPickerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGoalsPopoverOpen(false);
        setMentionPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [goalsPopoverOpen, mentionPickerOpen]);
  useEffect(() => {
    setFocusedTextDocument(null);
  }, [activeChapterId, activeSceneId]);

  const [binderFilter, setBinderFilter] = useState('');
  const [diffSnapshotId, setDiffSnapshotId] = useState<string | null>(null);
  const textHistoryRef = useRef(new Map<string, TextEditHistory>());
  const [, setTextHistoryVersion] = useState(0);
  const [focusedTextDocument, setFocusedTextDocument] = useState<FocusedTextDocument | null>(null);

  // Drag state
  const [dragChId, setDragChId] = useState<string | null>(null);
  const [dragScene, setDragScene] = useState<{ fromCh: string; sceneId: string } | null>(null);
  const [dropKey, setDropKey] = useState<string | null>(null);

  // Comment / suggestion composer
  const [commentBody, setCommentBody] = useState('');
  const [commentExcerpt, setCommentExcerpt] = useState('');
  const [snapLabel, setSnapLabel] = useState('');
  const [sugOrig, setSugOrig] = useState('');
  const [sugNew, setSugNew] = useState('');

  // AI drawer state
  const [aiRole, setAiRole] = useState<AIPersonaRole>('coauthor');
  const [aiPrompt, setAiPrompt] = useState('Continue the next two paragraphs preserving voice and tension.');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiOutput, setAiOutput] = useState('');

  // Inline Highlight-to-AI floating bar state
  const startReadAloud = useStudioToolsStore((s) => s.startReadAloud);
  const assistiveMenuHidden = useStudioToolsStore((s) => s.assistiveMenuHidden);
  const toggleAssistiveMenu = useStudioToolsStore((s) => s.toggleAssistiveMenu);
  const setAssistiveMenuHidden = useStudioToolsStore((s) => s.setAssistiveMenuHidden);
  const [selRange, setSelRange] = useState<{ start: number; end: number; text: string } | null>(null);
  const [inlineBusy, setInlineBusy] = useState(false);
  const [inlineResult, setInlineResult] = useState<{ action: string; model: string; text: string; rotatedFrom: string | null } | null>(null);

  const handleEditorSelect = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    if (assistiveMenuHidden) {
      if (selRange) setSelRange(null);
      return;
    }
    const ta = e.currentTarget;
    const s = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    const picked = ta.value.slice(s, end).trim();
    if (picked.length >= 8 && end > s) {
      setSelRange({ start: s, end, text: ta.value.slice(s, end) });
    } else if (!inlineBusy && !inlineResult) {
      setSelRange(null);
    }
  };

  const handleInlineAI = async (action: string, instruction: string) => {
    if (!selRange || !chapter) return;
    setInlineBusy(true);
    setInlineResult(null);
    try {
      const r = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          model: aiSettings.geminiModel || 'gemini-3.5-flash-lite',
          autoRotate: true,
          systemPrompt: 'You are a master literary line editor. Output ONLY the revised or continuation prose — zero preamble, zero quotes around the whole passage, zero markdown fences.',
          prompt: `Book: "${book.title}" (${book.genre}), Ch. ${chapter.number} "${chapter.title}".\nTask: ${instruction}\n\nPASSAGE:\n${selRange.text}`,
        }),
      });
      const data = await r.json();
      if (!r.ok || !data?.text) throw new Error(data?.raw?.error?.message || data?.error || `HTTP ${r.status}`);
      setInlineResult({
        action,
        model: data.model || aiSettings.geminiModel,
        rotatedFrom: data.rotatedFrom || null,
        text: String(data.text).trim(),
      });
    } catch (err) {
      pushToast(`Inline AI: ${err instanceof Error ? err.message : 'Request failed'}`, 'error');
    } finally {
      setInlineBusy(false);
    }
  };

  const applyInlineResult = (mode: 'replace' | 'insert') => {
    if (!selRange || !inlineResult || !chapter || !activeScene) return;
    const content = activeScene.content;
    const next =
      mode === 'replace'
        ? content.slice(0, selRange.start) + inlineResult.text + content.slice(selRange.end)
        : content.slice(0, selRange.end) + '\n\n' + inlineResult.text + content.slice(selRange.end);
    createSnapshot(chapter.id, `Pre-Inline AI (${inlineResult.action})`);
    changeSceneContent(chapter.id, activeScene.id, next);
    pushToast(mode === 'replace' ? 'Replaced selection (snapshot saved).' : 'Inserted after selection (snapshot saved).', 'success');
    setInlineResult(null);
    setSelRange(null);
  };

  const chapter = book.chapters.find((c) => c.id === activeChapterId) || book.chapters[0];
  const scenes = chapter?.scenes || [];
  const activeScene = scenes.find((sc) => sc.id === activeSceneId) || scenes[0];
  const currentAuthor = book.team.find((t) => t.role === activeRole) || book.team[0];
  const getTextHistory = (key: string, content: string) => {
    let history = textHistoryRef.current.get(key);
    if (!history) {
      history = { undo: [], redo: [], current: content, lastEditAt: 0, typingGroupOpen: false };
      textHistoryRef.current.set(key, history);
    }
    return history;
  };

  const changeSceneContent = (chapterId: string, sceneId: string, nextContent: string, coalesceTyping = false) => {
    const latestBook = useAppStore.getState().books.find((candidate) => candidate.id === book.id);
    const targetChapter = latestBook?.chapters.find((candidate) => candidate.id === chapterId);
    const targetScene = targetChapter?.scenes?.find((candidate) => candidate.id === sceneId);
    if (!targetScene || targetScene.content === nextContent) return;

    const key = `${book.id}:${chapterId}:${sceneId}`;
    const history = getTextHistory(key, targetScene.content);
    if (history.current !== targetScene.content) {
      history.current = targetScene.content;
      history.redo = [];
      history.typingGroupOpen = false;
    }
    const now = Date.now();
    const isNewTypingGroup = !history.typingGroupOpen || now - history.lastEditAt > 900;
    if (!coalesceTyping || isNewTypingGroup) {
      if (history.undo[history.undo.length - 1] !== targetScene.content) history.undo.push(targetScene.content);
      if (history.undo.length > 100) history.undo.shift();
    }
    history.redo = [];
    history.current = nextContent;
    history.lastEditAt = now;
    history.typingGroupOpen = coalesceTyping;
    setFocusedTextDocument({ chapterId, sceneId });
    setTextHistoryVersion((version) => version + 1);
    updateScene(chapterId, sceneId, { content: nextContent });
  };

  const historyTarget = focusedTextDocument || (chapter && activeScene ? { chapterId: chapter.id, sceneId: activeScene.id } : null);
  const getHistoryTargetContent = (target: FocusedTextDocument) => {
    const latestBook = useAppStore.getState().books.find((candidate) => candidate.id === book.id);
    return latestBook?.chapters.find((candidate) => candidate.id === target.chapterId)?.scenes?.find((scene) => scene.id === target.sceneId)?.content;
  };

  const undoTextEdit = () => {
    if (!historyTarget) return;
    const content = getHistoryTargetContent(historyTarget);
    if (content === undefined) return;
    const key = `${book.id}:${historyTarget.chapterId}:${historyTarget.sceneId}`;
    const history = getTextHistory(key, content);
    if (history.current !== content) {
      history.current = content;
      history.redo = [];
      history.typingGroupOpen = false;
    }
    const previous = history.undo.pop();
    if (previous === undefined) return;
    history.redo.push(content);
    history.current = previous;
    history.typingGroupOpen = false;
    setTextHistoryVersion((version) => version + 1);
    updateScene(historyTarget.chapterId, historyTarget.sceneId, { content: previous });
  };

  const redoTextEdit = () => {
    if (!historyTarget) return;
    const content = getHistoryTargetContent(historyTarget);
    if (content === undefined) return;
    const key = `${book.id}:${historyTarget.chapterId}:${historyTarget.sceneId}`;
    const history = getTextHistory(key, content);
    if (history.current !== content) {
      history.current = content;
      history.redo = [];
      history.typingGroupOpen = false;
    }
    const next = history.redo.pop();
    if (next === undefined) return;
    history.undo.push(content);
    history.current = next;
    history.typingGroupOpen = false;
    setTextHistoryVersion((version) => version + 1);
    updateScene(historyTarget.chapterId, historyTarget.sceneId, { content: next });
  };

  const historyTargetKey = historyTarget ? `${book.id}:${historyTarget.chapterId}:${historyTarget.sceneId}` : '';
  const currentTextHistory = historyTargetKey ? textHistoryRef.current.get(historyTargetKey) : undefined;
  const canUndoText = Boolean(currentTextHistory?.undo.length);
  const canRedoText = Boolean(currentTextHistory?.redo.length);

  const stats = useMemo(
    () => analyzeReadability(activeScene?.content ?? chapter?.content ?? ''),
    [activeScene?.content, chapter?.content]
  );
  const chapterWords = useMemo(() => countWords(chapter?.content || ''), [chapter?.content]);
  const totalBookWords = useMemo(
    () => book.chapters.reduce((a, c) => a + countWords(c.content), 0),
    [book.chapters]
  );
  const proofIssues = useMemo(
    () => (chapter ? runProofreadAudit([chapter], book.codex, 'US', ignoredIds) : []),
    [chapter, book.codex, ignoredIds]
  );

  const chapterComments = book.comments.filter((c) => c.chapterId === chapter?.id);
  const chapterSuggestions = book.suggestions.filter((s) => s.chapterId === chapter?.id);

  const filteredChapters = book.chapters.filter((c) => {
    const q = binderFilter.trim().toLowerCase();
    if (!q) return true;
    const scMatch = (c.scenes || []).some((s) => `${s.title} ${s.summary}`.toLowerCase().includes(q));
    return scMatch || `${c.title} ${c.partTitle} ${c.synopsis}`.toLowerCase().includes(q);
  });

  const fontClass =
    editorPrefs.fontFamily === 'eb_garamond'
      ? 'font-garamond'
      : editorPrefs.fontFamily === 'lora'
      ? 'font-lora'
      : editorPrefs.fontFamily === 'inter'
      ? 'font-sans'
      : editorPrefs.fontFamily === 'mono'
      ? 'font-mono'
      : 'font-serif';

  const measureClass =
    editorPrefs.measureWidth === 'narrow'
      ? 'max-w-[58ch]'
      : editorPrefs.measureWidth === 'wide'
      ? 'max-w-[82ch]'
      : 'max-w-[68ch]';

  const handleNormalize = () => {
    if (!chapter || !activeScene) return;
    const cleaned = normalizeTypography(activeScene.content, 'US');
    changeSceneContent(chapter.id, activeScene.id, cleaned);
    pushToast('Typography normalized (smart quotes, em-dashes, spacing, US style).', 'success');
  };

  const handleApplyIssueFix = (matchText: string, replacement?: string) => {
    if (!chapter || !activeScene || !replacement) return;
    const targetScene = (chapter.scenes || []).find((scene) => scene.content.includes(matchText));
    if (targetScene) {
      changeSceneContent(chapter.id, targetScene.id, targetScene.content.replace(matchText, replacement));
    } else if (chapter.content.includes(matchText)) {
      updateChapter(chapter.id, replaceTextInChapter(chapter, matchText, replacement));
    }
    pushToast(`Applied fix: "${matchText}" → "${replacement}"`, 'success');
  };

  const handleRunAI = async () => {
    if (!chapter || !aiPrompt.trim()) return;
    setAiLoading(true);
    const res = await runAITask({ role: aiRole, prompt: aiPrompt, book, chapter, scene: activeScene, settings: aiSettings });
    setAiOutput(res.text);
    addAIRun({
      provider: res.providerUsed,
      model: res.modelUsed,
      role: aiRole,
      chapterId: chapter.id,
      prompt: aiPrompt,
      output: res.text,
      applied: false,
    });
    setAiLoading(false);
  };

  const insertIntoDraft = (snippet: string) => {
    if (!chapter || !activeScene) return;
    const clean = snippet.split('\n—\n*Offline Studio Note')[0].trim();
    changeSceneContent(chapter.id, activeScene.id, `${activeScene.content.trimEnd()}\n\n${clean}`);
    pushToast('Inserted passage into active scene.', 'success');
  };

  // Split-screen options: Chapters, Scenes, Characters, Codex!
  const refOptions = [
    ...book.chapters
      .filter((c) => c.id !== chapter?.id)
      .map((c) => ({
        kind: 'chapter' as const,
        id: `ch:${c.id}`,
        chapterId: c.id,
        label: `Ch. ${c.number} · ${c.title}`,
        body: c.content,
        img: '',
      })),
    ...(chapter?.scenes || [])
      .filter((s) => s.id !== activeScene?.id)
      .map((s) => ({
        kind: 'scene' as const,
        id: `sc:${s.id}`,
        chapterId: chapter.id,
        sceneId: s.id,
        label: `Scene · ${s.title}`,
        body: s.content,
        img: '',
      })),
    ...book.characters.map((c) => ({
      kind: 'char' as const,
      id: `char:${c.id}`,
      label: `Character · ${c.name}`,
      body: `${c.tagline}\n\n${c.bio}\n\nTraits: ${(c.personalityTraits || []).join(', ')}\nFlaws: ${(c.flaws || []).join(', ')}\nVoice: ${c.voice.speechPattern}\nSample: ${c.voice.sampleLine}`,
      img: c.portraitUrl,
    })),
    ...book.codex.map((e) => ({
      kind: 'codex' as const,
      id: `cx:${e.id}`,
      label: `Codex · ${e.name}`,
      body: `${e.summary}\n\n${e.details}`,
      img: e.imageUrl || '',
    })),
  ];
  const activeRef = refOptions.find((r) => r.id === splitRefTarget) || refOptions[0];

  const diffSnap = diffSnapshotId ? chapter?.snapshots.find((s) => s.id === diffSnapshotId) : null;
  const diffLines = useMemo(
    () => (diffSnap && chapter ? computeLineDiff(diffSnap.content, chapter.content) : []),
    [diffSnap, chapter]
  );

  const sessionGoal = editorPrefs.sessionTargetWords || editorPrefs.dailyWordGoal || 1500;
  const sessionPct = Math.min(100, Math.round((editorPrefs.wordsWrittenToday / Math.max(1, sessionGoal)) * 100));
  const projectPct = Math.min(100, Math.round((totalBookWords / Math.max(1, book.targetTotalWords)) * 100));

  const openSceneInEditor = (chId: string, scId: string) => {
    selectScene(chId, scId);
    setExpandedCh((p) => ({ ...p, [chId]: true }));
    setViewMode('editor');
  };

  if (!chapter) return null;

  return (
    <div className="relative flex h-[calc(100vh-3.5rem)] overflow-hidden bg-canvas">
      {/* LEFT DRAGGABLE BINDER (Chapters + Nested Scenes) */}
      {!focusMode && (
        <aside className="w-56 xl:w-64 shrink-0 border-r border-line bg-elevated flex flex-col">
          <div className="p-3 border-b border-line space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <SectionEyebrow>Binder</SectionEyebrow>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => useStudioToolsStore.getState().openImportModal('manuscript')}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg border border-line bg-surface text-ink-secondary text-[11px] font-medium hover:text-accent hover:border-accent/40 transition-colors"
                  title="Import chapters (.docx, .epub, .md, .txt, .html)"
                >
                  <Upload className="w-3 h-3" /> Import
                </button>
                <button
                  onClick={() => createChapter()}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-accent-soft text-accent text-[11px] font-semibold hover:bg-accent hover:text-accent-ink transition-colors"
                >
                  <Plus className="w-3 h-3" /> Ch.
                </button>
              </div>
            </div>
            <input
              value={binderFilter}
              onChange={(e) => setBinderFilter(e.target.value)}
              placeholder="Filter chapters & scenes…"
              className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink placeholder:text-ink-muted"
            />
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {filteredChapters.map((ch) => {
              const selected = ch.id === chapter.id;
              const isExpanded = expandedCh[ch.id] ?? selected;
              const wc = countWords(ch.content);
              const chDrop = dropKey === `ch:${ch.id}`;

              return (
                <div
                  key={ch.id}
                  draggable
                  onDragStart={() => {
                    setDragChId(ch.id);
                    setDragScene(null);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropKey(`ch:${ch.id}`);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragChId) {
                      reorderChapter(dragChId, ch.id);
                    } else if (dragScene) {
                      moveScene(dragScene.fromCh, dragScene.sceneId, ch.id, (ch.scenes || []).length);
                    }
                    setDragChId(null);
                    setDragScene(null);
                    setDropKey(null);
                  }}
                  onDragEnd={() => {
                    setDragChId(null);
                    setDragScene(null);
                    setDropKey(null);
                  }}
                  className={`rounded-xl border transition-all ${
                    chDrop ? 'drop-target-active' : selected ? 'bg-surface border-accent/35 shadow-sm' : 'border-transparent'
                  }`}
                >
                  {/* Chapter row */}
                  <div
                    onClick={() => selectChapter(ch.id)}
                    className={`group flex items-center justify-between gap-1.5 p-2 rounded-xl cursor-pointer ${
                      selected ? '' : 'hover:bg-subtle/70'
                    }`}
                  >
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      <GripVertical className="w-3 h-3 text-ink-muted/40 group-hover:text-ink-muted shrink-0 cursor-grab" />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedCh((p) => ({ ...p, [ch.id]: !isExpanded }));
                        }}
                        className="p-0.5 text-ink-muted hover:text-ink shrink-0"
                      >
                        {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </button>
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: ch.labelColor || STAGE_COLOR_MAP[ch.status] }}
                      />
                      <span className="text-[10px] font-mono text-ink-muted">{String(ch.number).padStart(2, '0')}</span>
                      <span className={`text-xs truncate ${selected ? 'font-semibold text-ink' : 'font-medium text-ink-secondary'}`}>
                        {ch.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[9.5px] font-mono text-ink-muted tabular-nums group-hover:hidden">
                        {wc}
                      </span>
                      <div className="hidden group-hover:flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => {
                            createScene(ch.id);
                            setExpandedCh((p) => ({ ...p, [ch.id]: true }));
                          }}
                          className="p-0.5 text-ink-muted hover:text-accent"
                          title="Add scene"
                        >
                          <FilePlus2 className="w-3 h-3" />
                        </button>
                        {book.chapters.length > 1 && (
                          <button onClick={() => deleteChapter(ch.id)} className="p-0.5 text-ink-muted hover:text-danger" title="Delete chapter">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Nested draggable scenes */}
                  {isExpanded && (
                    <div className="px-2 pb-2 pl-6 space-y-0.5">
                      {(ch.scenes || []).map((sc, sIdx) => {
                        const scSelected = selected && sc.id === activeScene?.id;
                        const scDrop = dropKey === `sc:${ch.id}:${sc.id}`;
                        const scWords = countWords(sc.content);
                        return (
                          <div
                            key={sc.id}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              setDragScene({ fromCh: ch.id, sceneId: sc.id });
                              setDragChId(null);
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setDropKey(`sc:${ch.id}:${sc.id}`);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              if (dragScene) moveScene(dragScene.fromCh, dragScene.sceneId, ch.id, sIdx);
                              setDragScene(null);
                              setDropKey(null);
                            }}
                            onDragEnd={() => {
                              setDragScene(null);
                              setDropKey(null);
                            }}
                            onClick={() => {
                              selectScene(ch.id, sc.id);
                              if (viewMode === 'corkboard') setViewMode('editor');
                            }}
                            className={`group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg cursor-pointer text-[11px] border transition-all ${
                              scDrop
                                ? 'drop-target-active'
                                : scSelected
                                ? 'bg-accent-soft text-accent border-accent/25 font-medium'
                                : 'border-transparent text-ink-muted hover:bg-subtle/70 hover:text-ink'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: sc.labelColor || '#9a342d' }}
                              />
                              <span className="truncate">{sc.title}</span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-[9.5px] font-mono tabular-nums opacity-75 group-hover:hidden">
                                {scWords}
                              </span>
                              {(ch.scenes || []).length > 1 && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteScene(ch.id, sc.id);
                                  }}
                                  className="hidden group-hover:block text-ink-muted hover:text-danger"
                                  title="Delete scene"
                                >
                                  <Trash2 className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Binder Footer Project Word Goal */}
          <div className="p-3 border-t border-line space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-ink-muted">Project Goal</span>
              <span className="font-semibold text-ink tabular-nums">
                {totalBookWords.toLocaleString()} / {book.targetTotalWords.toLocaleString()} w
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
              <div className="h-full bg-accent rounded-full transition-all duration-300" style={{ width: `${Math.max(3, projectPct)}%` }} />
            </div>
          </div>
        </aside>
      )}

      {/* CENTER WORKSPACE (Toolbar + Editor | Corkboard | Outliner) */}
      <main className="relative flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Studio Toolbar */}
        <div className="relative min-h-12 shrink-0 border-b border-line bg-surface/85 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
          {/* Mode Switcher */}
          <div className="flex items-center gap-0.5 p-0.5 bg-subtle rounded-xl border border-line shrink-0">
            {[
              { id: 'editor' as const, label: 'Write', icon: Feather },
              { id: 'corkboard' as const, label: 'Corkboard', icon: LayoutGrid },
              { id: 'outliner' as const, label: 'Outliner', icon: ListTree },
            ].map((m) => {
              const Icon = m.icon;
              const active = viewMode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setViewMode(m.id)}
                  className={`relative flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                    active ? 'text-ink' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="manuscript-mode-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                      className="absolute inset-0 bg-surface rounded-lg shadow-sm border border-line"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">{m.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={undoTextEdit}
              disabled={!canUndoText}
              title="Undo last manuscript text edit (Ctrl/Cmd+Z)"
              aria-label="Undo manuscript text edit"
              className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] text-ink-secondary hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" /> Undo
            </button>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={redoTextEdit}
              disabled={!canRedoText}
              title="Redo manuscript text edit (Ctrl/Cmd+Shift+Z or Ctrl+Y)"
              aria-label="Redo manuscript text edit"
              className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] text-ink-secondary hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Redo2 className="h-3.5 w-3.5" /> Redo
            </button>
          </div>

          {viewMode === 'editor' && (
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <select
                value={editorPrefs.fontFamily}
                onChange={(e) => updateEditorPrefs({ fontFamily: e.target.value as any })}
                className="px-2 py-1 rounded-lg bg-subtle border border-line text-[11px] text-ink"
              >
                <option value="newsreader">Newsreader</option>
                <option value="eb_garamond">EB Garamond</option>
                <option value="lora">Lora</option>
                <option value="inter">Inter Sans</option>
                <option value="mono">JetBrains Mono</option>
              </select>
              <select
                value={editorPrefs.fontSize}
                onChange={(e) => updateEditorPrefs({ fontSize: Number(e.target.value) })}
                className="px-2 py-1 rounded-lg bg-subtle border border-line text-[11px] text-ink"
              >
                {[15, 16, 18, 20, 22].map((sz) => (
                  <option key={sz} value={sz}>{sz}px</option>
                ))}
              </select>

              {!assistiveMenuHidden && (
              <>
              <div className="h-4 w-px bg-line mx-0.5" />

              <div ref={mentionWrapRef} className="relative shrink-0">
                <button
                  onClick={() => {
                    setGoalsPopoverOpen(false);
                    setMentionPickerOpen((v) => !v);
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-subtle text-[11px] text-ink-secondary whitespace-nowrap"
                >
                  <AtSign className="w-3.5 h-3.5" /> Mention
                </button>
                {mentionPickerOpen && activeScene && (
                  <div className="fixed sm:absolute left-4 sm:left-0 top-28 sm:top-full sm:mt-1 z-20 w-52 bg-surface border border-line-strong rounded-xl shadow-sheet p-1.5 max-h-64 overflow-y-auto animate-fade-in">
                    <div className="px-2 py-1 text-[9.5px] uppercase font-semibold text-ink-muted">Characters & Lore</div>
                    {book.characters.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          changeSceneContent(chapter.id, activeScene.id, `${activeScene.content} ${c.name}`);
                          setMentionPickerOpen(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-subtle text-xs text-ink"
                      >
                        {c.name}
                      </button>
                    ))}
                    {book.codex.map((e) => (
                      <button
                        key={e.id}
                        onClick={() => {
                          changeSceneContent(chapter.id, activeScene.id, `${activeScene.content} ${e.name}`);
                          setMentionPickerOpen(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-subtle text-xs text-ink-secondary"
                      >
                        {e.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={handleNormalize}
                className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-subtle text-[11px] text-ink-secondary whitespace-nowrap"
                title="Smart quotes, em-dashes, spacing, US spelling"
              >
                <Wand2 className="w-3.5 h-3.5" /> Polish
              </button>

              <button
                onClick={() => activeScene && startReadAloud(activeScene.content || '', `Ch. ${chapter.number} · ${activeScene.title}`)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-subtle text-[11px] text-ink-secondary whitespace-nowrap"
                title="Listen to active scene via Browser TTS"
              >
                <Volume2 className="w-3.5 h-3.5" /> Listen
              </button>

              <button
                onClick={() => {
                  setSplitRefOpen((v) => {
                    const next = !v;
                    if (next) setInspectorOpen(false);
                    return next;
                  });
                }}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] whitespace-nowrap transition-colors ${
                  splitRefOpen ? 'bg-accent-soft text-accent font-medium' : 'hover:bg-subtle text-ink-secondary'
                }`}
                title="Split Screen: open any chapter, scene, character, or codex beside editor"
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5" /> Split Screen
              </button>

              <button
                onClick={() => {
                  useStudioToolsStore.getState().setNarrativeLabTab('pacing');
                  useAppStore.getState().setActiveNav('narrative-lab');
                }}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] whitespace-nowrap text-accent hover:bg-accent-soft transition-colors font-medium"
                title="Open Narrative Lab (Canon Guard, Voice DNA, Beta Panel, Pacing X-Ray, Table Read, Branches, ARC)"
              >
                <Sparkles className="w-3.5 h-3.5" /> Lab
              </button>
              </>
              )}
            </div>
          )}

          {/* Right: Live Session Goal Popover + Assistive Toggle + Inspector */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!assistiveMenuHidden && (
            <div ref={goalsWrapRef} className="flex items-center">
            <button
              onClick={() => {
                setMentionPickerOpen(false);
                setGoalsPopoverOpen((v) => !v);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-subtle hover:bg-line/70 border border-line text-[11px] text-ink transition-colors whitespace-nowrap"
              title="Word count goals & session tracker"
            >
              <Target className="w-3.5 h-3.5 text-sage" />
              <span className="font-mono tabular-nums">{editorPrefs.wordsWrittenToday.toLocaleString()}/{sessionGoal.toLocaleString()}</span>
              <span className="text-[10px] text-sage font-semibold">{sessionPct}%</span>
            </button>

            <OriginAwareMenu
              open={goalsPopoverOpen}
              origin="top-right"
              className="fixed sm:absolute right-4 sm:right-3 top-28 sm:top-full sm:mt-2 z-20 w-72 max-w-[calc(100%-1.5rem)] bg-surface border border-line-strong rounded-2xl shadow-sheet p-4 space-y-3"
            >
                <div className="flex items-center justify-between">
                  <SectionEyebrow>Word Count Goals</SectionEyebrow>
                  <button onClick={() => setGoalsPopoverOpen(false)} className="text-ink-muted hover:text-ink"><X className="w-3.5 h-3.5" /></button>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-secondary">Session Progress</span>
                    <span className="font-mono font-semibold text-sage">{sessionPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-subtle overflow-hidden">
                    <div className="h-full bg-sage rounded-full transition-all duration-300" style={{ width: `${sessionPct}%` }} />
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="number"
                      value={sessionGoal}
                      onChange={(e) => updateEditorPrefs({ sessionTargetWords: Math.max(100, Number(e.target.value) || 1000) })}
                      className="min-w-0 flex-1 px-2 py-1 rounded bg-canvas border border-line text-xs font-mono text-ink"
                    />
                    <HoldToConfirmButton
                      variant="outline"
                      size="sm"
                      label="Hold Reset"
                      holdingLabel="Resetting…"
                      doneLabel="Reset"
                      onConfirm={resetSessionGoal}
                      title="Press and hold to reset the session baseline; daily analytics are retained"
                      className="shrink-0"
                    />
                  </div>
                </div>
                <div className="space-y-1 pt-2 border-t border-line">
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-secondary">Chapter Target</span>
                    <span className="font-mono text-ink">{chapterWords} / {chapter.targetWords} w</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                    <div className="h-full bg-brass rounded-full transition-all" style={{ width: `${Math.min(100, Math.round((chapterWords / Math.max(1, chapter.targetWords)) * 100))}%` }} />
                  </div>
                </div>
                <div className="space-y-1 pt-2 border-t border-line">
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-secondary">Whole Book</span>
                    <span className="font-mono text-accent">{projectPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                    <div className="h-full bg-accent rounded-full transition-all" style={{ width: `${projectPct}%` }} />
                  </div>
                </div>
            </OriginAwareMenu>

            </div>
            )}
            <button
              onClick={() => {
                setGoalsPopoverOpen(false);
                setMentionPickerOpen(false);
                const hiding = !assistiveMenuHidden;
                toggleAssistiveMenu();
                pushToast(hiding ? 'Assistive menus hidden (⌘. to show).' : 'Assistive menus restored.', 'info');
              }}
              title={assistiveMenuHidden ? 'Show assistive menus & AI helpers (⌘.)' : 'Toggle assistive menus away while writing (⌘.)'}
              className={`px-2 py-1 rounded-lg text-[11px] flex items-center gap-1 border whitespace-nowrap transition-colors ${
                assistiveMenuHidden
                  ? 'border-accent/40 bg-accent-soft text-accent font-medium'
                  : 'border-line text-ink-secondary hover:bg-subtle hover:text-ink'
              }`}
            >
              {assistiveMenuHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              {assistiveMenuHidden && <span>Show Assistive</span>}
            </button>
            {!assistiveMenuHidden && (
            <button
              onClick={() => {
                setGoalsPopoverOpen(false);
                setMentionPickerOpen(false);
                setInspectorOpen((v) => !v);
              }}
              title="Toggle Inspector panel"
              className={`px-2 py-1 rounded-lg text-[11px] flex items-center gap-1 border whitespace-nowrap ${
                inspectorOpen ? 'border-accent/40 bg-accent-soft text-accent font-medium' : 'border-line text-ink-secondary hover:bg-subtle'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
            </button>
            )}
          </div>
        </div>

        {/* MAIN VIEW BODY */}
        {viewMode === 'corkboard' && <CorkboardView onOpenSceneInEditor={openSceneInEditor} />}
        {viewMode === 'outliner' && <OutlinerView onOpenSceneInEditor={openSceneInEditor} />}

        {viewMode === 'editor' && (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Active Scene Writing Sheet */}
            <div className="flex-1 overflow-y-auto px-4 py-6 lg:px-8 xl:px-10 bg-canvas paper-grain">
              <div className={`mx-auto ${measureClass} bg-paper border border-line rounded-2xl shadow-editorial px-5 py-7 md:px-8 lg:px-12 lg:py-12 min-h-[calc(100%-1.5rem)]`}>
                <div className="text-center mb-6">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-ink-muted">
                    {chapter.partTitle} · Chapter {chapter.number}
                    {scenes.length > 1 && activeScene ? ` · Scene ${scenes.findIndex((s) => s.id === activeScene.id) + 1} of ${scenes.length}` : ''}
                  </div>
                  <input
                    value={chapter.title}
                    onChange={(e) => updateChapter(chapter.id, { title: e.target.value })}
                    className="w-full text-center font-display text-2xl sm:text-3xl lg:text-4xl font-semibold text-ink bg-transparent border-none outline-none mt-1.5"
                    placeholder="Chapter Title"
                  />
                  {activeScene && (
                    <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-subtle/80 border border-line max-w-full">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: activeScene.labelColor }} />
                      <div className="relative inline-grid items-center max-w-[calc(100vw-6rem)]">
                        <span
                          aria-hidden="true"
                          className="invisible whitespace-pre font-serif italic text-xs px-0.5 truncate max-w-[320px]"
                        >
                          {activeScene.title || 'Scene heading…'}
                        </span>
                        <input
                          value={activeScene.title}
                          onChange={(e) => updateScene(chapter.id, activeScene.id, { title: e.target.value })}
                          className="absolute inset-0 w-full font-serif italic text-xs text-ink-secondary bg-transparent outline-none text-center px-0.5"
                          placeholder="Scene heading…"
                        />
                      </div>
                    </div>
                  )}
                  <div className="text-accent/60 text-xs mt-3 tracking-[0.4em]">✦ ✦ ✦</div>
                </div>

                {activeScene && (
                  <>
                    {selRange && !assistiveMenuHidden && (
                      <div className="mb-3 p-2.5 rounded-2xl bg-elevated/95 backdrop-blur border border-accent/35 shadow-editorial space-y-2 animate-fade-in">
                        <div className="flex items-start gap-2 justify-between">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-accent mr-1">
                              <Sparkles className="w-3 h-3" /> {selRange.text.trim().split(/\s+/).length}w selected
                            </span>
                            {[
                              { label: 'Tighten', inst: 'Tighten this passage by ~20%, cutting filler words while keeping exact voice and meaning.' },
                              { label: 'Sensory', inst: 'Enrich this passage with vivid, restrained sensory imagery fitting literary fiction.' },
                              { label: 'Dialogue', inst: 'Sharpen dialogue subtext, cadence, and beat tags in this passage.' },
                              { label: 'Show, Don’t Tell', inst: 'Rewrite telling phrases into concrete physical action and subtle emotion.' },
                              { label: 'Continue', inst: 'Write the next two atmospheric sentences continuing seamlessly from this passage.' },
                            ].map((btn) => (
                              <button
                                key={btn.label}
                                disabled={inlineBusy}
                                onClick={() => handleInlineAI(btn.label, btn.inst)}
                                className="px-2 py-1 rounded-lg bg-surface border border-line hover:border-accent/50 hover:text-accent text-[10.5px] font-medium text-ink transition-colors disabled:opacity-50"
                              >
                                {btn.label}
                              </button>
                            ))}
                            <button
                              onClick={() => startReadAloud(selRange.text, 'Selected Passage')}
                              className="px-2 py-1 rounded-lg bg-surface border border-line hover:border-accent/50 text-[10.5px] text-ink-secondary inline-flex items-center gap-1"
                            >
                              <Volume2 className="w-3 h-3" /> Read
                            </button>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              onClick={() => {
                                setInlineResult(null);
                                setSelRange(null);
                                setAssistiveMenuHidden(true);
                                pushToast('Assistive menus hidden (⌘. to restore).', 'info');
                              }}
                              title="Hide assistive menus while writing (⌘.)"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] text-ink-muted hover:text-ink hover:bg-subtle whitespace-nowrap"
                            >
                              <EyeOff className="w-3 h-3" /> Hide
                            </button>
                            <button
                              onClick={() => {
                                setInlineResult(null);
                                setSelRange(null);
                              }}
                              className="text-ink-muted hover:text-ink p-1"
                              title="Dismiss selection bar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {inlineBusy && (
                          <div className="flex items-center gap-2 text-[11px] text-accent px-1">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Polishing with auto-rotating Free Tier Gemini…
                          </div>
                        )}

                        {inlineResult && (
                          <div className="space-y-2 pt-2 border-t border-line">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="font-semibold text-sage uppercase tracking-wider">{inlineResult.action} Suggestion</span>
                              <span className="font-mono text-ink-muted">
                                {inlineResult.model}{inlineResult.rotatedFrom ? ' (auto-rotated)' : ''}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              <div className="p-2.5 rounded-xl bg-danger-soft/40 border border-danger/20 text-xs font-serif text-ink-secondary max-h-36 overflow-y-auto whitespace-pre-wrap">
                                {selRange.text}
                              </div>
                              <div className="p-2.5 rounded-xl bg-sage-soft/50 border border-sage/30 text-xs font-serif text-ink max-h-36 overflow-y-auto whitespace-pre-wrap">
                                {inlineResult.text}
                              </div>
                            </div>
                            <div className="flex items-center justify-end gap-1.5">
                              <Button size="sm" variant="ghost" onClick={() => setInlineResult(null)}>Discard</Button>
                              <Button size="sm" variant="outline" onClick={() => applyInlineResult('insert')}>Insert After</Button>
                              <Button size="sm" variant="primary" onClick={() => applyInlineResult('replace')}>
                                <Check className="w-3.5 h-3.5" /> Replace Selection
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    <textarea
                      value={activeScene.content}
                      onChange={(e) => changeSceneContent(chapter.id, activeScene.id, e.target.value, true)}
                      onFocus={() => setFocusedTextDocument({ chapterId: chapter.id, sceneId: activeScene.id })}
                      onBlur={() => setFocusedTextDocument(null)}
                      onKeyDown={(event) => {
                        if (!(event.metaKey || event.ctrlKey)) return;
                        if (event.key.toLowerCase() === 'z') {
                          event.preventDefault();
                          if (event.shiftKey) redoTextEdit();
                          else undoTextEdit();
                        } else if (event.key.toLowerCase() === 'y') {
                          event.preventDefault();
                          redoTextEdit();
                        }
                      }}
                      onSelect={handleEditorSelect}
                      placeholder={assistiveMenuHidden ? "Begin writing this scene… (⌘. to restore assistive menus)" : "Begin writing this scene… (Highlight 8+ words for Inline AI Polish!)"}
                      spellCheck={editorPrefs.spellcheckHighlight}
                      style={{ fontSize: `${editorPrefs.fontSize}px`, lineHeight: editorPrefs.lineHeight }}
                      className={`w-full min-h-[520px] resize-none bg-transparent text-ink outline-none focus:outline-none focus:ring-0 ${fontClass} leading-relaxed placeholder:text-ink-muted/60`}
                    />
                  </>
                )}

                <div className="mt-8 pt-4 border-t border-line flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                  <span>
                    Scene: <strong className="text-ink tabular-nums">{stats.words.toLocaleString()}</strong> w · Chapter:{' '}
                    <strong className="text-ink tabular-nums">{chapterWords.toLocaleString()}</strong> / {chapter.targetWords.toLocaleString()} w
                  </span>
                  <span>FK {stats.fleschKincaidGrade} · {stats.dialogueRatioPercent}% dialogue · ~{stats.readingTimeMinutes} min read</span>
                </div>
              </div>
            </div>

            {/* TRUE SPLIT SCREEN (Editable Reference Chapter / Scene OR Character / Codex) */}
            {splitRefOpen && activeRef && (
              <div className="w-[46%] max-w-[560px] shrink-0 border-l border-line bg-elevated flex flex-col p-5 overflow-y-auto animate-fade-in">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <SplitSquareHorizontal className="w-3.5 h-3.5 text-accent" />
                    <SectionEyebrow>Split Screen Reference</SectionEyebrow>
                  </div>
                  <button onClick={() => setSplitRefOpen(false)} className="text-ink-muted hover:text-ink">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <select
                  value={activeRef.id}
                  onChange={(e) => setSplitRefTarget(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-surface border border-line text-xs text-ink mb-4"
                >
                  <optgroup label="Chapters">
                    {refOptions.filter((r) => r.kind === 'chapter').map((r) => (
                      <option key={r.id} value={r.id}>{r.label}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Other Scenes in This Chapter">
                    {refOptions.filter((r) => r.kind === 'scene').map((r) => (
                      <option key={r.id} value={r.id}>{r.label}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Characters & Codex">
                    {refOptions.filter((r) => r.kind === 'char' || r.kind === 'codex').map((r) => (
                      <option key={r.id} value={r.id}>{r.label}</option>
                    ))}
                  </optgroup>
                </select>

                {activeRef.kind === 'scene' && activeRef.sceneId ? (
                  <textarea
                    value={activeRef.body}
                    onChange={(e) => changeSceneContent(activeRef.chapterId, activeRef.sceneId!, e.target.value, true)}
                    onFocus={() => setFocusedTextDocument({ chapterId: activeRef.chapterId, sceneId: activeRef.sceneId! })}
                    onBlur={() => setFocusedTextDocument(null)}
                    onKeyDown={(event) => {
                      if (!(event.metaKey || event.ctrlKey)) return;
                      if (event.key.toLowerCase() === 'z') {
                        event.preventDefault();
                        if (event.shiftKey) redoTextEdit();
                        else undoTextEdit();
                      } else if (event.key.toLowerCase() === 'y') {
                        event.preventDefault();
                        redoTextEdit();
                      }
                    }}
                    className={`flex-1 min-h-[420px] w-full p-4 rounded-xl bg-paper border border-line text-sm text-ink leading-relaxed outline-none ${fontClass}`}
                  />
                ) : activeRef.kind === 'chapter' ? (
                  <div className={`flex-1 p-5 rounded-xl bg-paper border border-line text-sm text-ink-secondary whitespace-pre-wrap leading-relaxed ${fontClass}`}>
                    {activeRef.body || 'Empty chapter draft.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeRef.img && (
                      <img src={activeRef.img} alt={activeRef.label} className="w-full max-h-72 object-cover rounded-xl border border-line" />
                    )}
                    <div className="text-xs text-ink-secondary whitespace-pre-wrap leading-relaxed bg-paper border border-line rounded-xl p-4">
                      {activeRef.body}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* RIGHT INSPECTOR */}
      {inspectorOpen && !focusMode && !assistiveMenuHidden && viewMode === 'editor' && (
        <>
          <div
            onClick={() => setInspectorOpen(false)}
            className="2xl:hidden absolute inset-0 bg-black/15 z-30"
            aria-hidden="true"
          />
          <aside className="2xl:static absolute right-0 top-0 bottom-0 z-40 w-80 max-w-[90vw] shrink-0 border-l border-line bg-elevated shadow-sheet 2xl:shadow-none flex flex-col">
          <div className="flex items-center border-b border-line bg-surface/60 pr-1">
          <div className="flex-1 grid grid-cols-5 p-1 gap-0.5">
            {[
              { id: 'meta' as const, icon: Eye, label: 'Meta' },
              { id: 'review' as const, icon: MessageSquare, label: 'Edits' },
              { id: 'proof' as const, icon: SpellCheck, label: 'Proof' },
              { id: 'ai' as const, icon: Sparkles, label: 'AI' },
              { id: 'history' as const, icon: History, label: 'Snaps' },
            ].map((t) => {
              const Icon = t.icon;
              const active = inspectorTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setInspectorTab(t.id)}
                  className={`flex flex-col items-center py-1.5 rounded-lg text-[9.5px] font-medium transition-colors ${
                    active ? 'bg-accent-soft text-accent' : 'text-ink-muted hover:bg-subtle hover:text-ink'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 mb-0.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
          <button
            onClick={() => setInspectorOpen(false)}
            className="2xl:hidden p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-subtle shrink-0"
            title="Close Inspector"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {inspectorTab === 'meta' && (
              <div className="space-y-3">
                {activeScene && (
                  <div className="p-3 rounded-xl bg-surface border border-line space-y-2.5">
                    <SectionEyebrow>Active Scene Card</SectionEyebrow>
                    <input
                      value={activeScene.title}
                      onChange={(e) => updateScene(chapter.id, activeScene.id, { title: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
                      placeholder="Scene title"
                    />
                    <textarea
                      rows={2}
                      value={activeScene.summary}
                      onChange={(e) => updateScene(chapter.id, activeScene.id, { summary: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
                      placeholder="Scene beat summary…"
                    />
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {SCENE_LABEL_COLORS.map((col) => (
                        <button
                          key={col.id}
                          onClick={() => updateScene(chapter.id, activeScene.id, { labelColor: col.id })}
                          className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 ${
                            activeScene.labelColor === col.id ? 'border-ink scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: col.id }}
                          title={col.name}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Chapter Stage</label>
                  <select
                    value={chapter.status}
                    onChange={(e) => updateChapter(chapter.id, { status: e.target.value as ChapterStatus })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
                  >
                    {PIPELINE_STAGES.map((st) => (
                      <option key={st.id} value={st.id}>{st.label}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Part / Act</label>
                    <input
                      value={chapter.partTitle}
                      onChange={(e) => updateChapter(chapter.id, { partTitle: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Word Target</label>
                    <input
                      type="number"
                      value={chapter.targetWords}
                      onChange={(e) => updateChapter(chapter.id, { targetWords: Number(e.target.value) || 2000 })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">POV Character</label>
                  <select
                    value={chapter.povCharacterId || ''}
                    onChange={(e) => updateChapter(chapter.id, { povCharacterId: e.target.value || undefined })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
                  >
                    <option value="">None / Omniscient</option>
                    {book.characters.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex justify-between text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    <span>Tension Score</span>
                    <span className="text-accent">{chapter.tensionScore}/10</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={chapter.tensionScore}
                    onChange={(e) => updateChapter(chapter.id, { tensionScore: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Chapter Notes</label>
                  <textarea
                    rows={3}
                    value={chapter.notes}
                    onChange={(e) => updateChapter(chapter.id, { notes: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink leading-relaxed"
                  />
                </div>
              </div>
            )}

            {inspectorTab === 'review' && (
              <div className="space-y-4">
                <div>
                  <SectionEyebrow className="mb-2">Tracked Changes ({chapterSuggestions.filter((s) => s.status === 'pending').length})</SectionEyebrow>
                  <div className="space-y-2 mb-3">
                    {chapterSuggestions.map((sg) => (
                      <div key={sg.id} className="p-2.5 rounded-xl bg-surface border border-line text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Badge variant={sg.status === 'accepted' ? 'sage' : sg.status === 'rejected' ? 'default' : 'brass'}>{sg.status}</Badge>
                          <span className="text-[10px] text-ink-muted capitalize">{sg.category}</span>
                        </div>
                        <div className="line-through text-danger/80 text-[11px]">{sg.originalText}</div>
                        <div className="text-sage font-medium text-[11px]">{sg.suggestedText}</div>
                        {sg.status === 'pending' && (
                          <div className="flex gap-1.5 pt-1">
                            <Button size="sm" variant="primary" className="flex-1" onClick={() => resolveSuggestion(sg.id, 'accepted')}>
                              <Check className="w-3 h-3" /> Accept
                            </Button>
                            <Button size="sm" variant="ghost" className="flex-1" onClick={() => resolveSuggestion(sg.id, 'rejected')}>
                              <X className="w-3 h-3" /> Reject
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="p-2.5 rounded-xl bg-subtle/60 border border-line space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Propose Tracked Edit</div>
                    <input value={sugOrig} onChange={(e) => setSugOrig(e.target.value)} placeholder="Exact phrase…" className="w-full px-2 py-1 rounded bg-surface border border-line text-[11px] text-ink" />
                    <input value={sugNew} onChange={(e) => setSugNew(e.target.value)} placeholder="Replacement…" className="w-full px-2 py-1 rounded bg-surface border border-line text-[11px] text-ink" />
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        if (!sugOrig.trim() || !sugNew.trim()) return;
                        addSuggestion({
                          chapterId: chapter.id,
                          authorId: currentAuthor.id,
                          originalText: sugOrig,
                          suggestedText: sugNew,
                          rationale: `Proposed by ${currentAuthor.name}`,
                          category: 'line',
                        });
                        setSugOrig('');
                        setSugNew('');
                      }}
                    >
                      Submit Suggestion
                    </Button>
                  </div>
                </div>

                <div>
                  <SectionEyebrow className="mb-2">Margin Comments ({chapterComments.length})</SectionEyebrow>
                  <div className="space-y-2 mb-2.5">
                    {chapterComments.map((cm) => {
                      const author = book.team.find((t) => t.id === cm.authorId);
                      return (
                        <div key={cm.id} className="p-2.5 rounded-xl bg-surface border border-line text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[11px] text-ink">{author?.name}</span>
                            <button onClick={() => toggleCommentStatus(cm.id)} className="text-[10px] text-accent hover:underline">
                              {cm.status === 'open' ? 'Resolve' : 'Reopen'}
                            </button>
                          </div>
                          {cm.excerpt && <div className="text-[10px] italic text-ink-muted border-l-2 border-accent/40 pl-2">“{cm.excerpt}”</div>}
                          <p className="text-[11px] text-ink-secondary leading-relaxed">{cm.body}</p>
                        </div>
                      );
                    })}
                  </div>
                  <div className="space-y-1.5">
                    <input value={commentExcerpt} onChange={(e) => setCommentExcerpt(e.target.value)} placeholder="Optional quote excerpt…" className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-[11px] text-ink" />
                    <textarea rows={2} value={commentBody} onChange={(e) => setCommentBody(e.target.value)} placeholder={`Comment as ${currentAuthor.name}…`} className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-[11px] text-ink" />
                    <Button
                      size="sm"
                      variant="primary"
                      className="w-full"
                      onClick={() => {
                        if (!commentBody.trim()) return;
                        addComment({
                          chapterId: chapter.id,
                          authorId: currentAuthor.id,
                          excerpt: commentExcerpt,
                          body: commentBody,
                          category: activeRole === 'proofreader' ? 'proofread' : activeRole === 'dev_editor' ? 'developmental' : 'line',
                          severity: 'suggestion',
                        });
                        setCommentBody('');
                        setCommentExcerpt('');
                      }}
                    >
                      Post Margin Comment
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'proof' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-surface border border-line text-center">
                    <div className="text-[10px] text-ink-muted uppercase">FK Grade</div>
                    <div className="font-display text-2xl font-semibold text-ink">{stats.fleschKincaidGrade}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface border border-line text-center">
                    <div className="text-[10px] text-ink-muted uppercase">Dialogue</div>
                    <div className="font-display text-2xl font-semibold text-ink">{stats.dialogueRatioPercent}%</div>
                  </div>
                </div>
                <SectionEyebrow>Active Flags ({proofIssues.length})</SectionEyebrow>
                {proofIssues.length === 0 ? (
                  <div className="text-xs text-sage bg-sage-soft p-3 rounded-xl">Clean pass! Zero flagged issues in this chapter.</div>
                ) : (
                  <div className="space-y-2">
                    {proofIssues.slice(0, 12).map((iss) => (
                      <div key={iss.id} className="p-2.5 rounded-xl bg-surface border border-line text-[11px] space-y-1">
                        <div className="flex items-center justify-between">
                          <Badge variant={iss.severity === 'error' ? 'danger' : iss.severity === 'warning' ? 'brass' : 'default'}>
                            {iss.type.replace('_', ' ')}
                          </Badge>
                          <button onClick={() => ignoreProofIssue(iss.id)} className="text-[10px] text-ink-muted hover:text-ink">Ignore</button>
                        </div>
                        <div className="font-mono text-accent text-[11px]">“{iss.matchText}”</div>
                        <div className="text-ink-muted leading-snug">{iss.message}</div>
                        {iss.replacement && (
                          <Button size="sm" variant="outline" className="w-full mt-1" onClick={() => handleApplyIssueFix(iss.matchText, iss.replacement)}>
                            Replace with “{iss.replacement}”
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {inspectorTab === 'ai' && (
              <div className="space-y-3">
                <SectionEyebrow>Co-Author & Editorial AI</SectionEyebrow>
                <select value={aiRole} onChange={(e) => setAiRole(e.target.value as AIPersonaRole)} className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink">
                  {(Object.keys(AI_PERSONA_META) as AIPersonaRole[]).map((r) => (
                    <option key={r} value={r}>{AI_PERSONA_META[r].label} ({AI_PERSONA_META[r].badge})</option>
                  ))}
                </select>
                <textarea rows={3} value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink" />
                <Button variant="primary" size="sm" className="w-full" disabled={aiLoading} onClick={handleRunAI}>
                  <Sparkles className="w-3.5 h-3.5" /> {aiLoading ? 'Composing…' : 'Run AI Persona'}
                </Button>
                {aiLoading && <div className="h-20 rounded-xl ai-shimmer border border-line" />}
                {aiOutput && !aiLoading && (
                  <div className="p-3 rounded-xl bg-surface border border-line text-[11.5px] text-ink-secondary leading-relaxed whitespace-pre-wrap space-y-2 animate-fade-in">
                    <div>{aiOutput}</div>
                    {aiRole === 'coauthor' && (
                      <Button variant="outline" size="sm" className="w-full" onClick={() => insertIntoDraft(aiOutput)}>
                        Insert into Active Scene
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}

            {inspectorTab === 'history' && (
              <div className="space-y-3">
                <div className="p-2.5 rounded-xl bg-surface border border-line space-y-2">
                  <SectionEyebrow>Save Version Snapshot</SectionEyebrow>
                  <input value={snapLabel} onChange={(e) => setSnapLabel(e.target.value)} placeholder="e.g. Pre-Line-Edit Freeze" className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
                  <Button
                    size="sm"
                    variant="primary"
                    className="w-full"
                    onClick={() => {
                      createSnapshot(chapter.id, snapLabel || `Snapshot · ${new Date().toLocaleTimeString()}`);
                      setSnapLabel('');
                    }}
                  >
                    Capture Snapshot
                  </Button>
                </div>
                <SectionEyebrow>Saved Versions ({chapter.snapshots.length})</SectionEyebrow>
                {chapter.snapshots.length === 0 ? (
                  <div className="text-xs text-ink-muted">Save a snapshot before major rewrites to compare diffs or roll back anytime.</div>
                ) : (
                  chapter.snapshots.map((sn) => {
                    const delta = chapterWords - sn.wordCount;
                    return (
                      <div key={sn.id} className="p-2.5 rounded-xl bg-surface border border-line space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-semibold text-ink">{sn.label}</div>
                          <button onClick={() => deleteSnapshot(chapter.id, sn.id)} className="text-ink-muted hover:text-danger"><Trash2 className="w-3 h-3" /></button>
                        </div>
                        <div className="text-[10px] text-ink-muted flex justify-between">
                          <span>{sn.wordCount} words · {new Date(sn.timestamp).toLocaleDateString()}</span>
                          <span className={delta >= 0 ? 'text-sage font-mono' : 'text-danger font-mono'}>
                            {delta >= 0 ? `+${delta}` : delta} w
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-secondary line-clamp-2 italic">“{sn.content.slice(0, 110)}…”</p>
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="outline" className="flex-1" onClick={() => setDiffSnapshotId(sn.id)}>
                            <GitCompare className="w-3 h-3" /> Diff
                          </Button>
                          <Button size="sm" variant="ghost" className="flex-1" onClick={() => restoreSnapshot(chapter.id, sn.id)}>
                            <RotateCcw className="w-3 h-3" /> Restore
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
          </aside>
        </>
      )}

      {/* Snapshot Diff Modal */}
      <Modal
        open={Boolean(diffSnap)}
        onClose={() => setDiffSnapshotId(null)}
        title={`Snapshot Diff — ${diffSnap?.label || ''}`}
        subtitle={`Comparing saved version (${diffSnap?.wordCount || 0} words) against current Chapter ${chapter.number} (${chapterWords} words).`}
        maxWidth="max-w-3xl"
      >
        <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-line bg-canvas p-4 font-mono text-[11.5px] space-y-1">
          {diffLines.map((ln, idx) => (
            <div
              key={idx}
              className={`px-2.5 py-1 rounded ${
                ln.kind === 'added'
                  ? 'bg-sage-soft text-sage'
                  : ln.kind === 'removed'
                  ? 'bg-danger-soft text-danger line-through'
                  : 'text-ink-secondary'
              }`}
            >
              <span className="inline-block w-4 select-none opacity-60">
                {ln.kind === 'added' ? '+' : ln.kind === 'removed' ? '−' : ' '}
              </span>
              {ln.text || ' '}
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="ghost" onClick={() => setDiffSnapshotId(null)}>Close</Button>
          {diffSnap && (
            <Button
              variant="primary"
              onClick={() => {
                restoreSnapshot(chapter.id, diffSnap.id);
                setDiffSnapshotId(null);
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore This Version
            </Button>
          )}
        </div>
      </Modal>
    </div>
  );
};
