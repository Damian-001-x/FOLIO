import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Sparkles,
  X,
  Send,
  Trash2,
  Copy,
  Check,
  ArrowDownToLine,
  ListPlus,
  BookOpen,
  Feather,
  Wand2,
  Compass,
  Megaphone,
  RefreshCw,
  Quote,
} from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { CompanionMode, useStudioToolsStore } from '../../store/useStudioToolsStore';
import { appendTextToChapter } from '../../lib/scenes';
import { countWords } from '../../data/seedData';
import { Badge, Button } from '../ui/Primitives';

interface CompanionMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode: CompanionMode;
  model?: string;
  rotatedFrom?: string | null;
  timestamp: string;
  isFallback?: boolean;
}

const HISTORY_KEY = 'folio_muse_history_v1';

const MODE_META: Record<
  CompanionMode,
  { label: string; short: string; icon: React.ComponentType<{ className?: string }>; systemPrompt: string; color: string }
> = {
  muse: {
    label: 'Creative Muse',
    short: 'Muse',
    icon: Sparkles,
    color: '#9a342d',
    systemPrompt:
      'You are FOLIO Muse, a perceptive literary writing companion embedded inside a novel-writing suite. Give sharp, warm, actionable creative guidance tailored to the active book context. Be concise and inspiring, avoiding filler.',
  },
  coach: {
    label: 'Story Coach',
    short: 'Coach',
    icon: Compass,
    color: '#a87528',
    systemPrompt:
      'You are a senior developmental editor and story architect. Diagnose structure, stakes, pacing, turning points, and character arcs with specific concrete suggestions grounded in the provided manuscript context.',
  },
  line_polish: {
    label: 'Line Polish',
    short: 'Polish',
    icon: Wand2,
    color: '#2e6a4f',
    systemPrompt:
      'You are a literary line editor. Tighten rhythm, strengthen verbs, cut filter words, and sharpen sensory imagery while faithfully preserving the author’s voice. Present polished prose cleanly so it can be inserted straight into a chapter.',
  },
  worldbuilder: {
    label: 'Worldbuilder',
    short: 'World',
    icon: BookOpen,
    color: '#3b6d9c',
    systemPrompt:
      'You are a worldbuilding & continuity dramaturg. Invent atmospheric lore rules, factions, sensory textures, and character ties that harmonize seamlessly with the existing canon.',
  },
  publicist: {
    label: 'Book Publicist',
    short: 'Pitch',
    icon: Megaphone,
    color: '#6c4f9b',
    systemPrompt:
      'You are a literary book publicist and acquiring editor. Craft compelling loglines, jacket blurbs, comp title rationales, and query hooks tailored for agents and discerning readers.',
  },
};

function loadAllHistory(): Record<string, CompanionMessage[]> {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveAllHistory(map: Record<string, CompanionMessage[]>) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function getQuickPrompts(activeNav: string, mode: CompanionMode): string[] {
  if (mode === 'publicist' || activeNav === 'portfolio' || activeNav === 'publishing') {
    return [
      'Write a magnetic one-sentence logline for this book.',
      'Draft a punchy 120-word back-cover blurb with stakes.',
      'Suggest 5 strong comp titles published recently & why.',
    ];
  }
  if (activeNav === 'characters') {
    return [
      'Give this character a sharper contradiction & hidden fear.',
      'Write 3 distinct dialogue lines revealing their voice.',
      'Propose a mid-book betrayal or turning-point beat.',
    ];
  }
  if (activeNav === 'codex') {
    return [
      'Add 3 sensory rules that make this world element feel tactile.',
      'How can this lore entry heighten conflict for our protagonist?',
      'Brainstorm 4 in-world terms, idioms, or taboos.',
    ];
  }
  if (activeNav === 'architect') {
    return [
      'Where could tension dip in this outline and how do I fix it?',
      'Suggest a twist at the midpoint that recontextualizes Act I.',
      'Strengthen the emotional question driving the finale.',
    ];
  }
  return [
    'Brainstorm 3 compelling directions for the next scene beat.',
    'Give me 3 sharper sensory details to anchor this chapter.',
    'What unspoken subtext could heighten the tension right here?',
  ];
}

export const AICompanion: React.FC = () => {
  const open = useStudioToolsStore((s) => s.companionOpen);
  const mode = useStudioToolsStore((s) => s.companionMode);
  const seedPrompt = useStudioToolsStore((s) => s.companionSeedPrompt);
  const setMode = useStudioToolsStore((s) => s.setCompanionMode);
  const close = useStudioToolsStore((s) => s.closeCompanion);
  const toggle = useStudioToolsStore((s) => s.toggleCompanion);
  const clearSeed = useStudioToolsStore((s) => s.clearCompanionSeed);

  const book = useActiveBook();
  const activeNav = useAppStore((s) => s.activeNav);
  const activeChapterId = useAppStore((s) => s.activeChapterId);
  const activeCharacterId = useAppStore((s) => s.activeCharacterId);
  const aiSettings = useAppStore((s) => s.aiSettings);
  const updateChapter = useAppStore((s) => s.updateChapter);
  const updateBook = useAppStore((s) => s.updateBook);
  const addPipelineTask = useAppStore((s) => s.addPipelineTask);
  const pushToast = useAppStore((s) => s.pushToast);

  const [historyMap, setHistoryMap] = useState<Record<string, CompanionMessage[]>>(loadAllHistory);
  const [input, setInput] = useState('');
  const [includeChapterCtx, setIncludeChapterCtx] = useState(true);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const messages = historyMap[book.id] || [];
  const activeChapter = book.chapters.find((c) => c.id === activeChapterId) || book.chapters[0];
  const activeChar = book.characters.find((c) => c.id === activeCharacterId);
  const totalWords = useMemo(
    () => book.chapters.reduce((a, c) => a + countWords(c.content), 0),
    [book.chapters]
  );

  const quickPrompts = useMemo(() => getQuickPrompts(activeNav, mode), [activeNav, mode]);

  // Global keyboard shortcut Cmd/Ctrl + J
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape' && open) {
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, toggle, close]);

  useEffect(() => {
    if (open && seedPrompt) {
      setInput(seedPrompt);
      clearSeed();
      setTimeout(() => inputRef.current?.focus(), 80);
    } else if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open, seedPrompt, clearSeed]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, loading, open]);

  const appendMessages = (bookId: string, additions: CompanionMessage[]) => {
    setHistoryMap((prev) => {
      const nextList = [...(prev[bookId] || []), ...additions].slice(-40);
      const nextMap = { ...prev, [bookId]: nextList };
      saveAllHistory(nextMap);
      return nextMap;
    });
  };

  const handleClear = () => {
    setHistoryMap((prev) => {
      const next = { ...prev };
      delete next[book.id];
      saveAllHistory(next);
      return next;
    });
    pushToast('Cleared FOLIO Muse thread for this book.', 'info');
  };

  const buildContextBlock = () => {
    const lines = [
      `BOOK: "${book.title}" (${book.genre}) — ${totalWords.toLocaleString()} / ${book.targetTotalWords.toLocaleString()} words, ${book.chapters.length} chapters, ${book.characters.length} characters.`,
      `CURRENT MODULE: ${activeNav}`,
    ];
    if (book.metadata.logline) lines.push(`LOGLINE: ${book.metadata.logline}`);
    if (book.portfolioThemes?.length) lines.push(`THEMES: ${book.portfolioThemes.join(', ')}`);
    if (book.metadata.compTitles?.length) lines.push(`COMPS: ${book.metadata.compTitles.join(', ')}`);
    if (activeNav === 'characters' && activeChar) {
      lines.push(`ACTIVE CHARACTER: ${activeChar.name} (${activeChar.role}) — ${activeChar.tagline}. Bio: ${(activeChar.bio || '').slice(0, 220)}`);
    }
    if (includeChapterCtx && activeChapter) {
      lines.push(
        `ACTIVE CHAPTER: Ch. ${activeChapter.number} "${activeChapter.title}" [status: ${activeChapter.status}, tension: ${activeChapter.tensionScore}/10]\nEXCERPT:\n${(activeChapter.content || '').slice(0, 2200)}`
      );
    }
    if (book.characters.length > 0 && activeNav !== 'characters') {
      lines.push(`CAST: ${book.characters.slice(0, 6).map((c) => `${c.name} (${c.role})`).join(', ')}`);
    }
    return lines.join('\n');
  };

  const sendMessage = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || loading) return;
    if (!promptOverride) setInput('');

    const userMsg: CompanionMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      mode,
      timestamp: new Date().toISOString(),
    };
    appendMessages(book.id, [userMsg]);
    setLoading(true);

    const recentTurns = messages
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'AUTHOR' : 'MUSE'}: ${m.content.slice(0, 600)}`)
      .join('\n\n');

    const fullPrompt = `${buildContextBlock()}

${recentTurns ? `RECENT CONVERSATION:\n${recentTurns}\n\n` : ''}AUTHOR REQUEST:
${text}`;

    try {
      const r = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          model: aiSettings.geminiModel || 'gemini-3.5-flash-lite',
          autoRotate: true,
          systemPrompt: MODE_META[mode].systemPrompt,
          prompt: fullPrompt,
        }),
      });
      const data = await r.json();
      if (!r.ok || !data?.text) {
        throw new Error(data?.raw?.error?.message || data?.error || `HTTP ${r.status}`);
      }
      appendMessages(book.id, [
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: String(data.text).trim(),
          mode,
          model: data.model || aiSettings.geminiModel || 'gemini-3.5-flash-lite',
          rotatedFrom: data.rotatedFrom || null,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      appendMessages(book.id, [
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: `Couldn't reach live Gemini right now (${msg}). Check Vercel env keys or try again in a moment — your thread is saved locally.`,
          mode,
          model: 'offline',
          isFallback: true,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
    pushToast('Copied reply to clipboard.', 'success');
  };

  const handleInsertIntoChapter = (text: string) => {
    if (!activeChapter) return;
    updateChapter(activeChapter.id, appendTextToChapter(activeChapter, text));
    pushToast(`Appended reply to Ch. ${activeChapter.number}: ${activeChapter.title}.`, 'success');
  };

  const handleSaveAsLogline = (text: string) => {
    const clean = text.replace(/^["'*\-\s]+|["'\s]+$/g, '').split('\n')[0].slice(0, 260);
    updateBook(book.id, { metadata: { logline: clean } });
    pushToast('Saved reply as book logline in Portfolio & Publishing.', 'success');
  };

  const handleSaveAsBlurb = (text: string) => {
    updateBook(book.id, { metadata: { backCoverBlurb: text.trim().slice(0, 1400) } });
    pushToast('Saved reply as back-cover blurb.', 'success');
  };

  const handleCreateTask = (text: string) => {
    const firstLine = text.replace(/[#*`]/g, '').split('\n').find((l) => l.trim()) || 'Follow up on Muse note';
    addPipelineTask({
      title: firstLine.trim().slice(0, 68),
      description: text.slice(0, 600),
      stage: 'revision',
      priority: 'medium',
      assigneeId: book.team[0]?.id || '',
      chapterId: activeChapter?.id,
      dueDate: '2027-01-20',
      tags: ['muse', mode],
    });
    pushToast('Created Production Board task from Muse suggestion.', 'success');
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={close}
            className="no-print fixed inset-0 bg-black/25 backdrop-blur-[1px] z-[55]"
          />
          <motion.aside
            initial={{ x: 420, opacity: 0.85 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 420, opacity: 0.85 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="no-print fixed right-0 top-0 bottom-0 w-full max-w-[420px] bg-surface border-l border-line shadow-sheet z-[60] flex flex-col"
            aria-label="FOLIO Muse AI Companion"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-line bg-elevated flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-accent text-accent-ink flex items-center justify-center shrink-0 shadow-sm">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display text-lg font-semibold text-ink leading-none">FOLIO Muse</h2>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-subtle border border-line text-ink-muted">⌘J</span>
                  </div>
                  <div className="text-[10.5px] text-ink-muted truncate mt-0.5">
                    Context-aware companion · {book.title}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    onClick={handleClear}
                    className="p-1.5 rounded-lg text-ink-muted hover:text-danger hover:bg-danger/10 transition-colors"
                    title="Clear conversation for this book"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={close}
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-subtle transition-colors"
                  title="Close (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Mode Switcher */}
            <div className="px-3 py-2.5 border-b border-line bg-canvas/60 space-y-2 shrink-0">
              <div className="grid grid-cols-5 gap-1">
                {(Object.keys(MODE_META) as CompanionMode[]).map((mKey) => {
                  const M = MODE_META[mKey];
                  const Icon = M.icon;
                  const active = mode === mKey;
                  return (
                    <button
                      key={mKey}
                      onClick={() => setMode(mKey)}
                      className={`flex flex-col items-center gap-0.5 py-1.5 rounded-lg border text-[10px] font-medium transition-all ${
                        active
                          ? 'bg-surface text-ink border-accent/45 shadow-xs'
                          : 'bg-transparent border-transparent text-ink-muted hover:bg-subtle hover:text-ink'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{M.short}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <label className="inline-flex items-center gap-1.5 text-ink-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeChapterCtx}
                    onChange={(e) => setIncludeChapterCtx(e.target.checked)}
                    className="rounded border-line accent-[var(--accent)]"
                  />
                  <span className="truncate max-w-[205px]">
                    Include Ch. {activeChapter?.number || 1}: {activeChapter?.title || 'Draft'}
                  </span>
                </label>
                <Badge variant="outline" className="capitalize shrink-0">
                  {activeNav.replace('-', ' ')}
                </Badge>
              </div>
            </div>

            {/* Conversation Stream */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col justify-center items-center text-center px-3 py-6 space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent border border-accent/20 flex items-center justify-center">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-xl font-semibold text-ink">
                      Ready to shape {book.title}
                    </h3>
                    <p className="text-xs text-ink-muted leading-relaxed">
                      Ask anything about plot, voice, character secrets, lore, or book positioning — I read your live context automatically.
                    </p>
                  </div>
                  <div className="w-full space-y-1.5 pt-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Quick Prompts</div>
                    {quickPrompts.map((qp) => (
                      <button
                        key={qp}
                        onClick={() => sendMessage(qp)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-canvas border border-line hover:border-accent/40 hover:bg-accent-soft/20 text-xs text-ink-secondary hover:text-ink transition-colors"
                      >
                        {qp}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} gap-1`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-accent text-accent-ink rounded-br-md'
                          : msg.isFallback
                            ? 'bg-brass-soft/60 border border-brass/30 text-ink rounded-bl-md'
                            : 'bg-canvas border border-line text-ink rounded-bl-md font-serif text-[13.5px]'
                      }`}
                    >
                      {msg.content}
                    </div>
                    {msg.role === 'assistant' && !msg.isFallback && (
                      <div className="flex flex-wrap items-center gap-1 px-1">
                        {msg.model && (
                          <span className="text-[9.5px] font-mono text-ink-muted mr-1">
                            {msg.rotatedFrom ? `${msg.model} (rotated)` : msg.model}
                          </span>
                        )}
                        <button
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-subtle hover:bg-line text-[10px] text-ink-secondary"
                        >
                          {copiedId === msg.id ? <Check className="w-2.5 h-2.5 text-sage" /> : <Copy className="w-2.5 h-2.5" />}
                          Copy
                        </button>
                        {activeChapter && (
                          <button
                            onClick={() => handleInsertIntoChapter(msg.content)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-subtle hover:bg-line text-[10px] text-ink-secondary"
                            title="Append cleanly to active chapter"
                          >
                            <ArrowDownToLine className="w-2.5 h-2.5" /> Ch. {activeChapter.number}
                          </button>
                        )}
                        {(mode === 'publicist' || activeNav === 'portfolio' || activeNav === 'publishing') && (
                          <>
                            <button
                              onClick={() => handleSaveAsLogline(msg.content)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-subtle hover:bg-line text-[10px] text-ink-secondary"
                            >
                              <Quote className="w-2.5 h-2.5" /> Logline
                            </button>
                            <button
                              onClick={() => handleSaveAsBlurb(msg.content)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-subtle hover:bg-line text-[10px] text-ink-secondary"
                            >
                              <Feather className="w-2.5 h-2.5" /> Blurb
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleCreateTask(msg.content)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-subtle hover:bg-line text-[10px] text-ink-secondary"
                        >
                          <ListPlus className="w-2.5 h-2.5" /> Task
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-ink-muted px-2 py-1">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-accent" />
                  <span>Thinking with {MODE_META[mode].label}…</span>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Composer */}
            <div className="p-3 border-t border-line bg-elevated space-y-2 shrink-0">
              {messages.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {quickPrompts.map((qp) => (
                    <button
                      key={qp}
                      onClick={() => sendMessage(qp)}
                      disabled={loading}
                      className="shrink-0 px-2.5 py-1 rounded-full bg-surface border border-line hover:border-accent/40 text-[10px] text-ink-secondary hover:text-ink transition-colors"
                    >
                      {qp.length > 36 ? `${qp.slice(0, 35)}…` : qp}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={`Ask ${MODE_META[mode].label} about "${book.title}"…`}
                  className="flex-1 resize-none px-3 py-2 rounded-xl bg-canvas border border-line focus:border-accent/50 outline-none text-xs text-ink leading-relaxed"
                />
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => sendMessage()}
                  disabled={loading || !input.trim()}
                  className="h-9 px-3"
                >
                  <Send className="w-3.5 h-3.5" />
                </Button>
              </div>
              <div className="flex items-center justify-between text-[9.5px] text-ink-muted px-0.5">
                <span>Enter to send · Shift+Enter newline · ⌘J toggle</span>
                <span>Auto-rotating Gemini Free Tier</span>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
