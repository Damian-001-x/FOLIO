import React, { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Download, CheckCircle2, Circle, RefreshCw, Plus, Trash2, ShieldCheck, AlertCircle, Upload, Sparkles } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { generateDraftIsbn13, validateIsbn13 } from '../../lib/isbn';
import { stageAIAuthorContext } from '../../lib/ai/authorContext';
import {
  exportDocx,
  exportEpub3,
  exportJsonBackup,
  exportMarkdown,
  exportPlainText,
  exportPrintHtml,
  exportPrintPdf,
  getDefaultCompileOptions,
  runCompile,
  CompilePreset,
} from '../../lib/export/exporters';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';

export const PublishingView: React.FC = () => {
  const book = useActiveBook();
  const updateMetadata = useAppStore((s) => s.updateMetadata);
  const toggleChecklistItem = useAppStore((s) => s.toggleChecklistItem);
  const addArcReviewer = useAppStore((s) => s.addArcReviewer);
  const updateArcReviewer = useAppStore((s) => s.updateArcReviewer);
  const deleteArcReviewer = useAppStore((s) => s.deleteArcReviewer);
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveNav = useAppStore((s) => s.setActiveNav);

  const [tab, setTab] = useState<'metadata' | 'royalties' | 'launch' | 'export'>('export');
  const [compileOpts, setCompileOpts] = useState(() => getDefaultCompileOptions(book));
  const [compiling, setCompiling] = useState(false);
  const [arcName, setArcName] = useState('');
  const [arcPlatform, setArcPlatform] = useState<'NetGalley' | 'Bookstagram' | 'BookTok' | 'Editorial' | 'Trade Press' | 'Newsletter'>('NetGalley');
  const [arcEmail, setArcEmail] = useState('');

  const m = book.metadata;
  const isbnCheck = useMemo(() => validateIsbn13(m.isbn13 || ''), [m.isbn13]);

  const royalties = useMemo(() => {
    const printNet = m.listPricePrint * (m.royaltyRatePrint / 100) * m.projectedPrintUnits;
    const ebookNet = m.listPriceEbook * (m.royaltyRateEbook / 100) * m.projectedEbookUnits;
    const audioNet = m.listPriceAudio * (m.royaltyRateAudio / 100) * m.projectedAudioUnits;
    const totalEarned = printNet + ebookNet + audioNet;
    const postAdvance = totalEarned - m.advanceAmount;
    return {
      printNet: Math.round(printNet),
      ebookNet: Math.round(ebookNet),
      audioNet: Math.round(audioNet),
      totalEarned: Math.round(totalEarned),
      postAdvance: Math.round(postAdvance),
      chart: [
        { channel: 'Print', earned: Math.round(printNet) },
        { channel: 'eBook', earned: Math.round(ebookNet) },
        { channel: 'Audio', earned: Math.round(audioNet) },
      ],
    };
  }, [m]);

  const runExport = async (kind: string) => {
    try {
      if (kind === 'epub') {
        await exportEpub3(book);
        pushToast('Valid EPUB3 package exported (.epub).', 'success');
      } else if (kind === 'docx') {
        await exportDocx(book);
        pushToast('Formatted DOCX manuscript exported.', 'success');
      } else if (kind === 'html') {
        exportPrintHtml(book);
        pushToast('Print-ready galley HTML exported.', 'success');
      } else if (kind === 'md') {
        exportMarkdown(book);
        pushToast('Markdown manuscript exported.', 'success');
      } else if (kind === 'txt') {
        exportPlainText(book);
        pushToast('Plain text manuscript exported.', 'success');
      } else {
        exportJsonBackup(book);
        pushToast('Full FOLIO JSON backup saved.', 'success');
      }
    } catch (e) {
      pushToast(`Export error: ${e instanceof Error ? e.message : 'Failed'}`, 'error');
    }
  };

  return (
    <div className="p-5 lg:p-8 max-w-[1440px] mx-auto space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionEyebrow>Distribution, Rights & Launch</SectionEyebrow>
          <h2 className="font-display text-4xl font-semibold text-ink">Publishing Command & Export</h2>
          <p className="text-xs text-ink-muted mt-1">
            Validate ISBN checksums, forecast royalties across formats, manage ARC reviewers, and ship valid EPUB3 / DOCX / Print HTML.
          </p>
        </div>
        <div className="flex flex-wrap p-1 bg-subtle rounded-xl border border-line text-xs">
          {[
            { id: 'metadata' as const, label: 'ISBN & Copy' },
            { id: 'royalties' as const, label: 'Royalties' },
            { id: 'launch' as const, label: 'ARCs & Checklist' },
            { id: 'export' as const, label: 'Compile & Export' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg font-medium ${tab === t.id ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'metadata' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <Panel className="xl:col-span-6 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionEyebrow>Bibliographic Metadata</SectionEyebrow>
              <Button size="sm" variant="outline" onClick={() => {
                stageAIAuthorContext(book.id, 'Focus on book metadata and positioning only. Propose useful updates for genre, logline, back-cover blurb, author bio, dedication, epigraph, acknowledgments, keywords, comp titles, or portfolio themes. Keep copy faithful to the manuscript and do not invent achievements or facts. Leave ISBN, rights, pricing, and publication dates unchanged.');
                setActiveNav('ai-author');
              }}>
                <Sparkles className="w-3.5 h-3.5" /> AI Author suggestions
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Title</label>
                <input value={m.title} onChange={(e) => updateMetadata({ title: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink" />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Subtitle</label>
                <input value={m.subtitle} onChange={(e) => updateMetadata({ subtitle: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Author Name</label>
                <input value={m.authorName} onChange={(e) => updateMetadata({ authorName: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs text-ink" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Imprint</label>
                <input value={m.imprint} onChange={(e) => updateMetadata({ imprint: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs text-ink" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Publication Date</label>
                <input type="date" value={m.pubDate} onChange={(e) => updateMetadata({ pubDate: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs text-ink" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Rights Territory</label>
                <input value={m.rightsTerritory} onChange={(e) => updateMetadata({ rightsTerritory: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs text-ink" />
              </div>
            </div>

            <div className="pt-3 border-t border-line space-y-2.5">
              <div className="flex items-center justify-between">
                <SectionEyebrow>ISBN-13 / GS1 Checksum Validator</SectionEyebrow>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const pair = generateDraftIsbn13();
                    updateMetadata({ isbn13: pair.isbn13, isbn10: pair.isbn10 });
                    pushToast('Generated checksum-valid draft ISBN pair.', 'info');
                  }}
                >
                  <RefreshCw className="w-3 h-3" /> Generate Draft
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input value={m.isbn13} onChange={(e) => updateMetadata({ isbn13: e.target.value })} placeholder="978-..." className="px-3 py-2 rounded-lg bg-canvas border border-line font-mono text-xs text-ink" />
                <input value={m.isbn10} onChange={(e) => updateMetadata({ isbn10: e.target.value })} placeholder="ISBN-10" className="px-3 py-2 rounded-lg bg-canvas border border-line font-mono text-xs text-ink" />
              </div>
              <div className={`flex items-center gap-2 text-xs px-3 py-2 rounded-lg ${isbnCheck.valid ? 'bg-sage-soft text-sage' : 'bg-danger-soft text-danger'}`}>
                {isbnCheck.valid ? <ShieldCheck className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{isbnCheck.message}</span>
              </div>
            </div>

            <div className="pt-2">
              <SectionEyebrow className="mb-1.5">BISAC Subject Codes</SectionEyebrow>
              <div className="space-y-1.5">
                {m.bisacCodes.map((code, i) => (
                  <div key={i} className="text-xs px-3 py-1.5 rounded-lg bg-subtle text-ink-secondary font-mono">{code}</div>
                ))}
              </div>
            </div>
          </Panel>

          <Panel className="xl:col-span-6 p-6 space-y-4">
            <SectionEyebrow>Commercial Pitch & Marketing Copy</SectionEyebrow>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">One-Sentence Logline</label>
              <textarea rows={2} value={m.logline} onChange={(e) => updateMetadata({ logline: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink leading-relaxed" />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Back-Cover Blurb</label>
              <textarea rows={6} value={m.backCoverBlurb} onChange={(e) => updateMetadata({ backCoverBlurb: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-canvas border border-line font-serif text-sm text-ink leading-relaxed" />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Literary Agent Query Letter Draft</label>
              <textarea rows={5} value={m.queryLetter} onChange={(e) => updateMetadata({ queryLetter: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink leading-relaxed" />
            </div>
          </Panel>
        </div>
      )}

      {tab === 'royalties' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <Panel className="xl:col-span-6 p-6 space-y-4">
            <SectionEyebrow>Format Pricing & Unit Forecasts</SectionEyebrow>
            {[
              { label: 'Print Trade PB', priceKey: 'listPricePrint', unitsKey: 'projectedPrintUnits', rateKey: 'royaltyRatePrint', maxUnits: 50000 },
              { label: 'Digital eBook', priceKey: 'listPriceEbook', unitsKey: 'projectedEbookUnits', rateKey: 'royaltyRateEbook', maxUnits: 80000 },
              { label: 'Audiobook', priceKey: 'listPriceAudio', unitsKey: 'projectedAudioUnits', rateKey: 'royaltyRateAudio', maxUnits: 25000 },
            ].map((row) => (
              <div key={row.label} className="p-4 rounded-xl bg-canvas border border-line space-y-2.5">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-ink">{row.label}</span>
                  <Badge variant="brass">Royalty {(m as any)[row.rateKey]}%</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-ink-muted">List Price ($)</label>
                    <input type="number" step="0.01" value={(m as any)[row.priceKey]} onChange={(e) => updateMetadata({ [row.priceKey]: Number(e.target.value) || 0 } as any)} className="w-full px-2 py-1 rounded bg-surface border border-line text-xs text-ink" />
                  </div>
                  <div>
                    <label className="text-[10px] text-ink-muted">Units Sold</label>
                    <input type="number" value={(m as any)[row.unitsKey]} onChange={(e) => updateMetadata({ [row.unitsKey]: Number(e.target.value) || 0 } as any)} className="w-full px-2 py-1 rounded bg-surface border border-line text-xs text-ink" />
                  </div>
                  <div>
                    <label className="text-[10px] text-ink-muted">Rate (%)</label>
                    <input type="number" value={(m as any)[row.rateKey]} onChange={(e) => updateMetadata({ [row.rateKey]: Number(e.target.value) || 0 } as any)} className="w-full px-2 py-1 rounded bg-surface border border-line text-xs text-ink" />
                  </div>
                </div>
              </div>
            ))}
            <div>
              <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Advance Against Royalties ($)</label>
              <input type="number" value={m.advanceAmount} onChange={(e) => updateMetadata({ advanceAmount: Number(e.target.value) || 0 })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm font-mono text-ink" />
            </div>
          </Panel>

          <Panel className="xl:col-span-6 p-6 space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-xl bg-subtle/80 border border-line">
                <SectionEyebrow>Total Earned Royalties</SectionEyebrow>
                <div className="font-display text-4xl font-semibold text-ink mt-1 tabular-nums">${royalties.totalEarned.toLocaleString()}</div>
              </div>
              <div className={`p-4 rounded-xl border ${royalties.postAdvance >= 0 ? 'bg-sage-soft border-sage/30' : 'bg-danger-soft border-danger/30'}`}>
                <SectionEyebrow>Net After Advance</SectionEyebrow>
                <div className={`font-display text-4xl font-semibold mt-1 tabular-nums ${royalties.postAdvance >= 0 ? 'text-sage' : 'text-danger'}`}>
                  {royalties.postAdvance >= 0 ? '+' : ''}${royalties.postAdvance.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={royalties.chart} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" vertical={false} />
                  <XAxis dataKey="channel" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', borderRadius: 12, fontSize: 12 }} />
                  <Bar dataKey="earned" fill="var(--accent)" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
      )}

      {tab === 'launch' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <Panel className="xl:col-span-6 p-6 space-y-4">
            <SectionEyebrow>Pre-Launch Gates ({m.checklist.filter((c) => c.done).length}/{m.checklist.length})</SectionEyebrow>
            <div className="space-y-2">
              {m.checklist.map((item) => (
                <button
                  key={item.id}
                  onClick={() => toggleChecklistItem(item.id)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                    item.done ? 'bg-sage-soft/50 border-sage/30' : 'bg-canvas border-line hover:border-line-strong'
                  }`}
                >
                  {item.done ? <CheckCircle2 className="w-4 h-4 text-sage shrink-0" /> : <Circle className="w-4 h-4 text-ink-muted shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <div className={`text-xs font-medium ${item.done ? 'line-through text-ink-muted' : 'text-ink'}`}>{item.label}</div>
                  </div>
                  <Badge variant="outline">{item.phase}</Badge>
                </button>
              ))}
            </div>
          </Panel>

          <Panel className="xl:col-span-6 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <SectionEyebrow>ARC Reviewer Tracker ({m.arcReviewers.length})</SectionEyebrow>
              <Button
                size="sm"
                variant="outline"
                onClick={() => useStudioToolsStore.getState().openImportModal('arcs')}
              >
                <Upload className="w-3 h-3" /> Import ARC List
              </Button>
            </div>
            <div className="space-y-2.5">
              {m.arcReviewers.map((r) => (
                <div key={r.id} className="p-3.5 rounded-xl bg-canvas border border-line space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-ink">{r.name}</span>
                      <Badge variant="brass" className="ml-2">{r.platform}</Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={r.status}
                        onChange={(e) => updateArcReviewer(r.id, { status: e.target.value as any })}
                        className="px-2 py-0.5 rounded bg-surface border border-line text-[11px] text-ink"
                      >
                        <option value="invited">Invited</option>
                        <option value="sent">Sent</option>
                        <option value="reading">Reading</option>
                        <option value="reviewed">Reviewed</option>
                        <option value="declined">Declined</option>
                      </select>
                      <button onClick={() => deleteArcReviewer(r.id)} className="text-ink-muted hover:text-danger">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {r.pullQuote && <p className="text-[11px] italic font-serif text-ink-secondary">“{r.pullQuote}”</p>}
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-line grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input value={arcName} onChange={(e) => setArcName(e.target.value)} placeholder="Reviewer name…" className="px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
              <select value={arcPlatform} onChange={(e) => setArcPlatform(e.target.value as any)} className="px-2 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink">
                <option>NetGalley</option><option>Bookstagram</option><option>BookTok</option><option>Editorial</option><option>Trade Press</option><option>Newsletter</option>
              </select>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  if (!arcName.trim()) return;
                  addArcReviewer({ name: arcName, platform: arcPlatform, email: arcEmail || 'arc@example.com', status: 'invited' });
                  setArcName('');
                  setArcEmail('');
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Add ARC
              </Button>
            </div>
          </Panel>
        </div>
      )}

      {tab === 'export' && (
        <div className="space-y-6">
          <Panel className="p-6 space-y-5 border-accent/25">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <SectionEyebrow>Industry-Standard Compile Engine</SectionEyebrow>
                  <Badge variant="accent">PDF · EPUB3 · Shunn</Badge>
                </div>
                <h3 className="font-display text-3xl font-semibold text-ink mt-0.5">Compile Manuscript</h3>
              </div>
              <Button
                variant="primary"
                size="lg"
                disabled={compiling || compileOpts.includedChapterIds.length === 0}
                onClick={async () => {
                  setCompiling(true);
                  try {
                    const msg = await runCompile(book, {
                      ...compileOpts,
                      includedChapterIds: compileOpts.includedChapterIds.filter((id) =>
                        book.chapters.some((c) => c.id === id)
                      ),
                    });
                    pushToast(msg, 'success');
                  } catch (e) {
                    pushToast(`Compile error: ${e instanceof Error ? e.message : 'Failed'}`, 'error');
                  }
                  setCompiling(false);
                }}
              >
                <Download className="w-4 h-4" /> {compiling ? 'Compiling…' : 'Compile & Download'}
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 space-y-2.5">
                <SectionEyebrow>1. Output Format Preset</SectionEyebrow>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {([
                    { id: 'print_pdf', label: 'Print-Ready PDF', sub: `${m.trimSize} trim, TOC & folios` },
                    { id: 'shunn_manuscript', label: 'Standard Manuscript', sub: 'Shunn PDF (12pt Courier)' },
                    { id: 'epub3', label: 'EPUB3 eBook', sub: 'Kindle / Apple / Kobo' },
                    { id: 'trade_paperback', label: 'Word (.docx)', sub: 'Editable publisher proof' },
                    { id: 'print_html', label: 'Print Galley HTML', sub: '@page drop-cap CSS' },
                    { id: 'markdown', label: 'Markdown (.md)', sub: 'Portable source archive' },
                  ] as Array<{ id: CompilePreset; label: string; sub: string }>).map((pr) => {
                    const active = compileOpts.preset === pr.id;
                    return (
                      <button
                        key={pr.id}
                        onClick={() => setCompileOpts({ ...compileOpts, preset: pr.id })}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          active ? 'border-accent bg-accent-soft/60 shadow-sm' : 'border-line bg-canvas hover:border-line-strong'
                        }`}
                      >
                        <div className="text-xs font-semibold text-ink">{pr.label}</div>
                        <div className="text-[10px] text-ink-muted mt-0.5">{pr.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <SectionEyebrow>2. Chapters ({compileOpts.includedChapterIds.length}/{book.chapters.length})</SectionEyebrow>
                  <button
                    onClick={() =>
                      setCompileOpts({
                        ...compileOpts,
                        includedChapterIds:
                          compileOpts.includedChapterIds.length === book.chapters.length ? [] : book.chapters.map((c) => c.id),
                      })
                    }
                    className="text-[10px] text-accent hover:underline"
                  >
                    {compileOpts.includedChapterIds.length === book.chapters.length ? 'Clear all' : 'Select all'}
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto rounded-xl border border-line bg-canvas p-2 space-y-1">
                  {book.chapters.map((ch) => {
                    const checked = compileOpts.includedChapterIds.includes(ch.id);
                    return (
                      <label key={ch.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-subtle cursor-pointer text-xs">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCompileOpts({
                              ...compileOpts,
                              includedChapterIds: checked
                                ? compileOpts.includedChapterIds.filter((id) => id !== ch.id)
                                : [...compileOpts.includedChapterIds, ch.id],
                            })
                          }
                          className="accent-[var(--accent)]"
                        />
                        <span className="text-[10px] font-mono text-ink-muted">{ch.number}.</span>
                        <span className="truncate text-ink">{ch.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-3 space-y-2.5">
                <SectionEyebrow>3. Front & Back Matter</SectionEyebrow>
                <div className="rounded-xl border border-line bg-canvas p-3 space-y-2 text-xs text-ink-secondary">
                  {[
                    ['includeTitlePage', 'Title Page'],
                    ['includeDedication', 'Dedication'],
                    ['includeEpigraph', 'Epigraph'],
                    ['includeToc', 'Table of Contents'],
                    ['includeChapterSubtitles', 'Chapter Subtitles'],
                    ['includeSceneSeparators', 'Scene Break Marks'],
                    ['includeAcknowledgments', 'Acknowledgments'],
                  ].map(([k, lbl]) => (
                    <label key={k} className="flex items-center justify-between cursor-pointer">
                      <span>{lbl}</span>
                      <input
                        type="checkbox"
                        checked={(compileOpts as any)[k]}
                        onChange={(e) => setCompileOpts({ ...compileOpts, [k]: e.target.checked })}
                        className="accent-[var(--accent)]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </Panel>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { id: 'pdf', title: 'Print-Ready PDF (.pdf)', desc: 'Instant binary PDF with trim-size geometry, running headers, TOC, and page numbers.', badge: 'IngramSpark · Print' },
              { id: 'epub', title: 'EPUB3 eBook (.epub)', desc: 'Standards-compliant zipped EPUB3 package with OPF manifest, XHTML chapters, CSS, and nav TOC.', badge: 'KDP · Apple · Kobo' },
              { id: 'docx', title: 'Microsoft Word (.docx)', desc: 'Publisher-submission formatted Word file with title page, dedication, page breaks, and serif prose.', badge: 'Agents & Editors' },
              { id: 'html', title: 'Print Galley (.html)', desc: 'Standalone HTML with @page trim-size CSS, drop caps, ornamental breaks, ready to proof.', badge: 'Browser Proof' },
              { id: 'md', title: 'Markdown Source (.md)', desc: 'Clean portable Markdown manuscript including metadata header and chapter markers.', badge: 'Git / Obsidian' },
              { id: 'json', title: 'Full Project Backup (.json)', desc: 'Lossless export of chapters, scenes, cast dossiers, timelines, codex, comments, and metadata.', badge: 'Restore Anytime' },
            ].map((card) => (
              <Panel key={card.id} className="tactile-card p-5 flex flex-col justify-between gap-4">
                <div>
                  <Badge variant="accent">{card.badge}</Badge>
                  <h3 className="font-display text-2xl font-semibold text-ink mt-2">{card.title}</h3>
                  <p className="text-xs text-ink-muted mt-1.5 leading-relaxed">{card.desc}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (card.id === 'pdf') {
                      exportPrintPdf(book, compileOpts);
                      pushToast('Print-ready PDF exported.', 'success');
                    } else runExport(card.id);
                  }}
                >
                  <Download className="w-3.5 h-3.5" /> Download {card.id.toUpperCase()}
                </Button>
              </Panel>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
