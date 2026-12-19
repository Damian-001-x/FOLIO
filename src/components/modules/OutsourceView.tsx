import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check, Globe, ImagePlus, Link2, Loader2, MapPin, RefreshCw, ScrollText,
  Sparkles, Trash2, Upload, UserRound, X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';
import { LibraryBook, listCloudBooks, listDeviceBooks } from '../../lib/library/libraryStore';
import {
  buildOutsourcedItem, fileToCompressedDataUrl, generateCharacterImage,
  generateOutsourcedItem, researchPlotPoint, OutsourceResearch,
} from '../../lib/outsource/outsourceEngine';
import { AI_PERSONA_META } from '../../lib/ai/aiEngine';
import { OutsourcedItem, OutsourcedKind } from '../../types';

const SOURCE_KEY = 'folio-outsource-source';

const KIND_META: Record<OutsourcedKind, { label: string; icon: React.ElementType; tint: string; blurb: string }> = {
  character: { label: 'Character', icon: UserRound, tint: '#9A342D', blurb: 'Cast dossier + portrait' },
  lore: { label: 'Lore', icon: ScrollText, tint: '#806843', blurb: 'World Codex entry' },
  location: { label: 'Location', icon: MapPin, tint: '#3E6680', blurb: 'Place in the World Codex' },
};

const STATUS_META: Record<OutsourcedItem['status'], { label: string; cls: string }> = {
  pending: { label: 'Awaiting review', cls: 'bg-[#c9a25b]/15 text-[#6b5320] border-[#c9a25b]/40' },
  approved: { label: 'Approved · in book', cls: 'bg-[#435a4c]/15 text-[#2f4438] border-[#435a4c]/40' },
  rejected: { label: 'Rejected', cls: 'bg-[#9a342d]/10 text-[#7c2b25] border-[#9a342d]/30' },
};

export default function OutsourceView() {
  const books = useAppStore((s) => s.books);
  const activeBookId = useAppStore((s) => s.activeBookId);
  const updateBook = useAppStore((s) => s.updateBook);
  const importCharacters = useAppStore((s) => s.importCharacters);
  const importCodexEntries = useAppStore((s) => s.importCodexEntries);
  const addOutsourcedItems = useAppStore((s) => s.addOutsourcedItems);
  const updateOutsourcedItem = useAppStore((s) => s.updateOutsourcedItem);
  const addAIRun = useAppStore((s) => s.addAIRun);
  const pushToast = useAppStore((s) => s.pushToast);
  const aiSettings = useAppStore((s) => s.aiSettings);
  const updateAISettings = useAppStore((s) => s.updateAISettings);

  const book = useMemo(() => books.find((b) => b.id === activeBookId) || books[0], [books, activeBookId]);
  const isGlobal = Boolean(book?.isGlobal);
  const items = book?.outsourcedItems || [];

  const [kind, setKind] = useState<OutsourcedKind>('character');
  const [plotText, setPlotText] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [imageBusyId, setImageBusyId] = useState<string | null>(null);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [source, setSource] = useState<{ id: string; title: string; author: string } | null>(() => {
    try {
      const raw = localStorage.getItem(SOURCE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetId = useRef<string | null>(null);

  const refreshLibrary = useCallback(async () => {
    try {
      const [cloud, device] = await Promise.all([listCloudBooks(), listDeviceBooks()]);
      const all = [...cloud, ...device];
      setLibraryBooks(all.filter((b) => b.isGlobal));
    } catch {
      setLibraryBooks([]);
    }
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  const selectSource = (id: string) => {
    const found = libraryBooks.find((b) => b.id === id);
    const next = found ? { id: found.id, title: found.title, author: found.author } : null;
    setSource(next);
    try {
      if (next) localStorage.setItem(SOURCE_KEY, JSON.stringify(next));
      else localStorage.removeItem(SOURCE_KEY);
    } catch {
      // Storage is best-effort.
    }
  };

  // Outsource runs are routed through the studio's Research & Worldbuilding Agent.
  // The Gemini toggle switches the whole pipeline (research + generation) to
  // Gemini models; when off, the Research Agent's routed provider is used.
  const useGemini = aiSettings.outsourceUseGemini !== false;
  const agentProvider = aiSettings.roleRouting.researcher || aiSettings.activeProvider;
  const effectiveProvider = useGemini ? 'gemini' : agentProvider;
  const serverProvider =
    effectiveProvider === 'openai' ? 'openai'
    : effectiveProvider === 'anthropic' ? 'anthropic'
    : effectiveProvider === 'gemini' ? 'gemini'
    : 'offline';
  const model =
    effectiveProvider === 'gemini' ? aiSettings.geminiModel
    : effectiveProvider === 'openai' ? aiSettings.openaiModel
    : effectiveProvider === 'anthropic' ? aiSettings.anthropicModel
    : '';
  const agentSystemPrompt = AI_PERSONA_META.researcher.systemPrompt;
  const visualAgentPrompt = AI_PERSONA_META.art_director.systemPrompt;

  const plotLines = plotText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const outsourceOne = async (plotPoint: string, replaceId?: string) => {
    // Agent step 1–3: plan queries, gather sources, synthesize a cited brief.
    const research: OutsourceResearch = await researchPlotPoint({
      query: plotPoint,
      isGlobal,
      bookTitle: book.title,
      bookGenre: book.genre,
      kind,
      agentSystemPrompt,
      provider: serverProvider,
      model,
    });
    const generated = await generateOutsourcedItem({
      kind,
      plotPoint,
      book,
      isGlobal,
      references: research.references,
      research,
      agentSystemPrompt,
      visualAgentPrompt,
      sourceBookTitle: source?.title,
      provider: serverProvider,
      model,
    });
    const item = buildOutsourcedItem(kind, plotPoint, isGlobal, research.references, generated, research);

    // Record the agent run in the AI Studio history.
    addAIRun({
      provider: agentProvider,
      model: model || 'default',
      role: 'researcher',
      prompt: `Outsource ${kind}: ${plotPoint.slice(0, 140)}`,
      output: (research.brief || generated.summary || generated.name).slice(0, 800),
      applied: true,
    });

    if (replaceId) {
      updateOutsourcedItem(replaceId, {
        name: item.name,
        summary: item.summary,
        references: item.references,
        researchBrief: item.researchBrief,
        keyFacts: item.keyFacts,
        authenticityNotes: item.authenticityNotes,
        suggestedAngles: item.suggestedAngles,
        characterDraft: item.characterDraft,
        codexDraft: item.codexDraft,
        status: 'pending',
      });
    } else {
      addOutsourcedItems([item]);
    }
  };

  const handleOutsource = async () => {
    if (!book || !plotLines.length || busy) return;
    setBusy(true);
    try {
      for (const line of plotLines) {
        await outsourceOne(line);
      }
      setPlotText('');
    } finally {
      setBusy(false);
    }
  };

  const handleRetry = async (item: OutsourcedItem) => {
    setBusyItemId(item.id);
    try {
      await outsourceOne(item.plotPoint, item.id);
    } finally {
      setBusyItemId(null);
    }
  };

  const handleApprove = (item: OutsourcedItem) => {
    if (item.kind === 'character' && item.characterDraft) {
      importCharacters([{ ...item.characterDraft, portraitUrl: item.imageUrl || item.characterDraft.portraitUrl }]);
    } else if (item.codexDraft) {
      importCodexEntries([item.codexDraft]);
    }
    updateOutsourcedItem(item.id, { status: 'approved' });
  };

  const handleRemove = (item: OutsourcedItem) => {
    updateBook(book.id, { outsourcedItems: items.filter((it) => it.id !== item.id) });
  };

  const handleGeneratePortrait = async (item: OutsourcedItem) => {
    const prompt =
      item.characterDraft?.visualSpecs?.aiImagePrompt ||
      `Oil painting character portrait inspired by: ${item.plotPoint.slice(0, 90)}, atmospheric rim lighting, no text, no watermark`;
    setImageBusyId(item.id);
    try {
      const result = await generateCharacterImage(prompt);
      if (result.url) {
        updateOutsourcedItem(item.id, { imageUrl: result.url, imageSource: 'ai' });
        pushToast('Portrait generated.', 'success');
      } else {
        pushToast(result.error || 'Portrait generation failed.', 'error');
      }
    } finally {
      setImageBusyId(null);
    }
  };

  const handleUploadClick = (item: OutsourcedItem) => {
    uploadTargetId.current = item.id;
    fileInputRef.current?.click();
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = uploadTargetId.current;
    e.target.value = '';
    if (!file || !targetId) return;
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      updateOutsourcedItem(targetId, { imageUrl: dataUrl, imageSource: 'upload' });
      pushToast('Image attached.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not read that image.', 'error');
    }
  };

  if (!book) return null;

  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-16 pt-6 sm:px-6">
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleUploadFile} />

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionEyebrow>Outsource</SectionEyebrow>
          <h1 className="mt-1 font-serif text-2xl text-ink">Plot Point Outsourcing</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Turn plot points into ready-to-review characters with portraits, lore and locations.
            {isGlobal ? ' This is a global book — every item is grounded in live internet references.' : ' Mark the book as global to ground generations in internet references.'}
          </p>
        </div>
        <Badge>{items.length} item{items.length === 1 ? '' : 's'} in queue</Badge>
      </div>

      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        {/* ── Scope panel ───────────────────────────────── */}
        <div className="space-y-5">
          <Panel className="p-5">
            <SectionEyebrow>Source &amp; scope</SectionEyebrow>
            <button
              onClick={() => updateBook(book.id, { isGlobal: !isGlobal })}
              className={`mt-3 flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                isGlobal ? 'border-accent/50 bg-accent/10' : 'border-line hover:bg-subtle'
              }`}
            >
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${isGlobal ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong'}`}>
                {isGlobal && <Check size={13} strokeWidth={3} />}
              </span>
              <span>
                <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Globe size={13} /> Global book
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ink-secondary">
                  Internet-referenced: generations are grounded in real sources and keep their links.
                </span>
              </span>
            </button>

            {isGlobal && (
              <div className="mt-4">
                <div className="flex items-center justify-between">
                  <SectionEyebrow>Global library source</SectionEyebrow>
                  <button onClick={() => void refreshLibrary()} className="rounded-md p-1 text-ink-muted hover:bg-subtle hover:text-ink" title="Refresh list">
                    <RefreshCw size={12} />
                  </button>
                </div>
                <select
                  value={source?.id || ''}
                  onChange={(e) => selectSource(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-line bg-subtle px-3 py-2 text-xs text-ink outline-none focus:border-accent"
                >
                  <option value="">— No source book —</option>
                  {libraryBooks.map((b) => (
                    <option key={b.id} value={b.id}>{b.title}{b.author ? ` · ${b.author}` : ''}</option>
                  ))}
                </select>
                {source && (
                  <p className="mt-2 text-xs text-ink-secondary">
                    Plot points will be outsourced with reference to <span className="text-ink">“{source.title}”</span>.
                  </p>
                )}
                {!libraryBooks.length && (
                  <p className="mt-2 text-xs text-ink-muted">
                    No global books in your Library yet — toggle “Global book” on a Library title to use it as a source.
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 rounded-lg bg-subtle p-3 text-xs leading-relaxed text-ink-secondary">
              <span className="font-medium text-ink">Review queue:</span> nothing joins the book until you approve it.
              Approved characters land in the Cast Bible; lore and locations in the World Codex.
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionEyebrow>How it works</SectionEyebrow>
            <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-ink-secondary">
              <li className="flex gap-2"><span className="font-semibold text-accent">1</span> Paste plot points, one per line.</li>
              <li className="flex gap-2"><span className="font-semibold text-accent">2</span> {isGlobal ? 'The Research & Worldbuilding Agent plans queries, gathers real sources (Wikipedia + Fandom wiki lore), and writes a cited brief.' : 'The Research Agent drafts each element from your project context.'}</li>
              <li className="flex gap-2"><span className="font-semibold text-accent">3</span> Review each item — approve, reject or regenerate.</li>
              <li className="flex gap-2"><span className="font-semibold text-accent">4</span> Generate or upload a portrait, then approve to import.</li>
            </ol>
          </Panel>
        </div>

        {/* ── Composer + queue ──────────────────────────── */}
        <div className="space-y-5">
          <Panel className="p-5">
            <SectionEyebrow>Outsource new plot points</SectionEyebrow>
            <div className="mt-3 flex flex-wrap gap-2">
              {(Object.keys(KIND_META) as OutsourcedKind[]).map((k) => {
                const meta = KIND_META[k];
                const Icon = meta.icon;
                const active = kind === k;
                return (
                  <button
                    key={k}
                    onClick={() => setKind(k)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                      active ? 'border-accent bg-accent/10 text-ink' : 'border-line text-ink-secondary hover:bg-subtle'
                    }`}
                  >
                    <Icon size={14} style={{ color: meta.tint }} />
                    <span className="font-medium">{meta.label}</span>
                    <span className="text-ink-muted">{meta.blurb}</span>
                  </button>
                );
              })}
            </div>
            <textarea
              value={plotText}
              onChange={(e) => setPlotText(e.target.value)}
              rows={4}
              placeholder={'One plot point per line…\ne.g. A cartographer who maps a city that rewrites itself each night\ne.g. The salt-covenant binding the harbor league'}
              className="mt-3 w-full resize-y rounded-xl border border-line bg-subtle px-3.5 py-3 text-sm leading-relaxed text-ink outline-none placeholder:text-ink-muted focus:border-accent"
            />
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={() => updateAISettings({ outsourceUseGemini: !useGemini })}
                aria-pressed={useGemini}
                className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2 text-left transition-colors hover:bg-subtle"
              >
                <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${useGemini ? 'bg-accent' : 'bg-line-strong'}`}>
                  <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${useGemini ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
                </span>
                <span>
                  <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
                    <Sparkles size={11} className={useGemini ? 'text-accent' : 'text-ink-muted'} /> Use Gemini
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-relaxed text-ink-muted">
                    {useGemini
                      ? 'Research & generation run on Gemini models.'
                      : `Off — the Research Agent's routed provider runs the pipeline (${agentProvider}).`}
                  </span>
                </span>
              </button>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-xs text-ink-secondary">
                {plotLines.length
                  ? `${plotLines.length} plot point${plotLines.length === 1 ? '' : 's'} ready · ${KIND_META[kind].label.toLowerCase()}s`
                  : 'Each line becomes one generated item.'}
                {serverProvider === 'offline' && <span className="ml-1 text-ink-muted">(offline studio drafts)</span>}
              </p>
              <Button variant="primary" onClick={() => void handleOutsource()} disabled={busy || !plotLines.length}>
                {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                {busy ? 'Outsourcing…' : `Outsource ${plotLines.length || ''}`}
              </Button>
            </div>
          </Panel>

          <AnimatePresence initial={false}>
            {items.length === 0 ? (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Panel className="p-10 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-ink-muted">
                    <Sparkles size={20} />
                  </div>
                  <p className="mt-3 text-sm font-medium text-ink">Nothing outsourced yet</p>
                  <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-ink-secondary">
                    Paste plot points above and FOLIO will draft characters, lore and locations —
                    {isGlobal ? ' grounded in internet references —' : ''} ready for your review.
                  </p>
                </Panel>
              </motion.div>
            ) : (
              items.map((item) => {
                const meta = KIND_META[item.kind];
                const Icon = meta.icon;
                const status = STATUS_META[item.status];
                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                  >
                    <Panel className="overflow-hidden">
                      <div className="flex flex-wrap items-start gap-4 p-5">
                        {item.kind === 'character' && (
                          <div className="h-28 w-24 shrink-0 overflow-hidden rounded-xl border border-line bg-subtle">
                            {item.imageUrl ? (
                              <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-ink-muted">
                                <ImagePlus size={16} />
                                <span className="text-[9px] uppercase tracking-wider">no portrait</span>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="min-w-[220px] flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                              <Icon size={11} style={{ color: meta.tint }} /> {meta.label}
                            </span>
                            <span className={`rounded-lg border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${status.cls}`}>{status.label}</span>
                            {item.isGlobal && (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-accent">
                                <Globe size={10} /> internet-referenced
                              </span>
                            )}
                          </div>
                          <h3 className="mt-2 font-serif text-lg text-ink">{item.name}</h3>
                          {item.summary && <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.summary}</p>}
                          <p className="mt-2 rounded-lg bg-subtle px-2.5 py-1.5 text-[11px] italic text-ink-muted">
                            Plot point: “{item.plotPoint}”
                          </p>

                          {item.kind === 'character' && item.characterDraft && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {item.characterDraft.role && <Badge>{item.characterDraft.role}</Badge>}
                              {item.characterDraft.psychology?.archetype && <Badge>{item.characterDraft.psychology.archetype}</Badge>}
                              {(item.characterDraft.personalityTraits || []).slice(0, 4).map((t) => (
                                <Badge key={t}>{t}</Badge>
                              ))}
                            </div>
                          )}

                          {item.references.length > 0 && (
                            <div className="mt-2.5">
                              <SectionEyebrow>References</SectionEyebrow>
                              <div className="mt-1 space-y-1">
                                {item.references.map((r) => (
                                  <a
                                    key={r.url}
                                    href={r.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-start gap-1.5 text-xs text-accent hover:underline"
                                  >
                                    <Link2 size={11} className="mt-0.5 shrink-0" />
                                    <span>
                                      {r.title}
                                      {r.source === 'fandom' ? (
                                        <span className="ml-1.5 rounded border border-line bg-surface px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-ink-muted">
                                          Fandom · {r.sourceLabel || 'fan wiki'}
                                        </span>
                                      ) : r.sourceLabel && r.sourceLabel !== 'Wikipedia' ? (
                                        <span className="ml-1.5 rounded border border-line bg-surface px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-ink-muted">
                                          {r.sourceLabel}
                                        </span>
                                      ) : null}
                                    </span>
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}

                          {(item.researchBrief || (item.keyFacts || []).length > 0) && (
                            <div className="mt-2.5 rounded-xl border border-line bg-subtle/60 p-3">
                              <SectionEyebrow>Research agent brief</SectionEyebrow>
                              {item.researchBrief && (
                                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{item.researchBrief}</p>
                              )}
                              {(item.keyFacts || []).length > 0 && (
                                <ul className="mt-2 space-y-1">
                                  {(item.keyFacts || []).map((fact, index) => (
                                    <li key={index} className="flex gap-1.5 text-[11px] leading-relaxed text-ink-secondary">
                                      <Check size={11} className="mt-0.5 shrink-0 text-[#435a4c]" />
                                      <span>
                                        {fact.fact}
                                        {fact.sourceUrl && (
                                          <>
                                            {' — '}
                                            <a href={fact.sourceUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">source</a>
                                          </>
                                        )}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {(item.authenticityNotes || []).length > 0 && (
                                <p className="mt-2 text-[11px] italic leading-relaxed text-ink-muted">
                                  {(item.authenticityNotes || []).join(' ')}
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex w-full flex-col gap-2 sm:w-auto">
                          {item.kind === 'character' && item.status !== 'approved' && (
                            <div className="flex gap-2">
                              <Button size="sm" variant="outline" onClick={() => void handleGeneratePortrait(item)} disabled={imageBusyId === item.id}>
                                {imageBusyId === item.id ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                                {item.imageUrl ? 'Redo portrait' : 'Generate portrait'}
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => handleUploadClick(item)}>
                                <Upload size={12} /> Upload
                              </Button>
                            </div>
                          )}
                          <div className="flex gap-2">
                            {item.status === 'pending' ? (
                              <>
                                <Button size="sm" variant="primary" onClick={() => handleApprove(item)}>
                                  <Check size={12} /> Approve
                                </Button>
                                <Button size="sm" variant="danger" onClick={() => updateOutsourcedItem(item.id, { status: 'rejected' })}>
                                  <X size={12} /> Reject
                                </Button>
                              </>
                            ) : (
                              <Button size="sm" variant="outline" onClick={() => updateOutsourcedItem(item.id, { status: 'pending' })}>
                                Restore to queue
                              </Button>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" variant="ghost" onClick={() => void handleRetry(item)} disabled={busyItemId === item.id}>
                              {busyItemId === item.id ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Regenerate
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleRemove(item)}>
                              <Trash2 size={12} /> Remove
                            </Button>
                          </div>
                        </div>
                      </div>
                    </Panel>
                  </motion.div>
                );
              })
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
