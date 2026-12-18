import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Plus,
  Copy,
  Trash2,
  Upload,
  Download,
  Sparkles,
  BookOpen,
  Palette,
  Megaphone,
  Layers,
  Check,
  X,
  RefreshCw,
  FileUp,
  RotateCcw,
} from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { BookProject } from '../../types';
import { countWords } from '../../data/seedData';
import { STUDIO_ASSETS } from '../../data/embeddedAssets';
import { compressUploadedImage } from '../../lib/colorExtract';
import { computeSpineWidthInches } from '../../lib/isbn';
import { exportJsonBackup, exportPrintPdf } from '../../lib/export/exporters';
import { safeParseJson } from '../../lib/ai/characterStudio';
import { BookJacketPreview } from '../studio/BookJacketPreview';
import { Badge, Button, Modal, Panel, SectionEyebrow } from '../ui/Primitives';
import { HoldToConfirmButton, LiquidHeartButton, VelocityTiltCard } from '../ui/TactileMotion';

const ACCENT_SWATCHES = [
  { name: 'Oxblood', hex: '#9a342d' },
  { name: 'Antique Brass', hex: '#a87528' },
  { name: 'Forest Sage', hex: '#2e6a4f' },
  { name: 'Harbor Slate', hex: '#3b6d9c' },
  { name: 'Deep Plum', hex: '#6c4f9b' },
  { name: 'Charcoal Ink', hex: '#2e2a25' },
  { name: 'Terracotta', hex: '#b4532a' },
  { name: 'Midnight Teal', hex: '#1f5f61' },
];

const JACKET_STYLES: Array<{
  id: NonNullable<BookProject['coverStyle']>;
  label: string;
  desc: string;
}> = [
  { id: 'photo_overlay', label: 'Photo Overlay', desc: 'Full-bleed art with accent gradient.' },
  { id: 'minimal_typographic', label: 'Minimal Cloth', desc: 'Classic linen solid & gilt border.' },
  { id: 'classic_band', label: 'Editorial Band', desc: 'Framed top art & cream lower plate.' },
  { id: 'split_arch', label: 'Arch Vignette', desc: 'Dark gradient jacket with arch frame.' },
];

const PORTFOLIO_STATUSES: Array<{
  id: NonNullable<BookProject['portfolioStatus']>;
  label: string;
  badge: 'default' | 'accent' | 'brass' | 'sage' | 'outline';
}> = [
  { id: 'concept', label: 'Concept', badge: 'outline' },
  { id: 'drafting', label: 'Drafting', badge: 'accent' },
  { id: 'revising', label: 'Revising', badge: 'brass' },
  { id: 'on_submission', label: 'On Submission', badge: 'brass' },
  { id: 'published', label: 'Published', badge: 'sage' },
  { id: 'archived', label: 'Archived', badge: 'default' },
];

export const PortfolioView: React.FC = () => {
  const books = useAppStore((s) => s.books);
  const activeBook = useActiveBook();
  const selectBook = useAppStore((s) => s.selectBook);
  const createBook = useAppStore((s) => s.createBook);
  const updateBook = useAppStore((s) => s.updateBook);
  const duplicateBook = useAppStore((s) => s.duplicateBook);
  const deleteBook = useAppStore((s) => s.deleteBook);
  const importBookJson = useAppStore((s) => s.importBookJson);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const aiSettings = useAppStore((s) => s.aiSettings);
  const pushToast = useAppStore((s) => s.pushToast);
  const openCompanion = useStudioToolsStore((s) => s.openCompanion);
  const heartedIds = useStudioToolsStore((s) => s.heartedIds);
  const toggleHeart = useStudioToolsStore((s) => s.toggleHeart);

  const [tab, setTab] = useState<'identity' | 'pitch' | 'structure'>('identity');
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newGenre, setNewGenre] = useState('Literary Fiction');
  const [newAuthor, setNewAuthor] = useState(activeBook.metadata.authorName || 'Author');
  const [newTarget, setNewTarget] = useState(80000);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [themeDraft, setThemeDraft] = useState('');
  const [compDraft, setCompDraft] = useState('');
  const [aiPitchLoading, setAiPitchLoading] = useState<'blurb' | 'comps' | null>(null);
  const [coverDrag, setCoverDrag] = useState(false);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const bookWords = activeBook.chapters.reduce((a, c) => a + countWords(c.content), 0);
  const bookScenes = activeBook.chapters.reduce((a, c) => a + (c.scenes?.length || 1), 0);
  const estPages = Math.max(48, Math.round(bookWords / 265) + 14);
  const spineInches = computeSpineWidthInches(estPages, activeBook.metadata.paperStock);
  const pct = Math.min(100, Math.round((bookWords / Math.max(1, activeBook.targetTotalWords)) * 100));

  const handleCoverUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      pushToast('Please choose a JPG, PNG, or WebP cover image.', 'warning');
      return;
    }
    try {
      const dataUrl = await compressUploadedImage(file, 960, 0.85);
      updateBook(activeBook.id, { metadata: { coverUrl: dataUrl } });
      pushToast('Custom book cover uploaded & saved to portfolio.', 'success');
    } catch (e) {
      pushToast(`Cover upload failed: ${e instanceof Error ? e.message : 'Error'}`, 'error');
    }
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      importBookJson(parsed);
    } catch {
      pushToast('Could not parse JSON backup file.', 'error');
    }
  };

  const handleCreateBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createBook({
      title: newTitle,
      subtitle: newSubtitle,
      genre: newGenre,
      targetTotalWords: newTarget,
      authorName: newAuthor,
    });
    setNewTitle('');
    setNewSubtitle('');
    setNewModalOpen(false);
    setActiveNav('portfolio');
  };

  const addChip = (field: 'themes' | 'comps', raw: string, reset: (v: string) => void) => {
    const val = raw.trim();
    if (!val) return;
    if (field === 'themes') {
      const current = activeBook.portfolioThemes || [];
      if (!current.includes(val)) updateBook(activeBook.id, { portfolioThemes: [...current, val] });
    } else {
      const current = activeBook.metadata.compTitles || [];
      if (!current.includes(val)) updateBook(activeBook.id, { metadata: { compTitles: [...current, val] } });
    }
    reset('');
  };

  const removeChip = (field: 'themes' | 'comps', idx: number) => {
    if (field === 'themes') {
      updateBook(activeBook.id, {
        portfolioThemes: (activeBook.portfolioThemes || []).filter((_, i) => i !== idx),
      });
    } else {
      updateBook(activeBook.id, {
        metadata: { compTitles: (activeBook.metadata.compTitles || []).filter((_, i) => i !== idx) },
      });
    }
  };

  const handleAiPitch = async (kind: 'blurb' | 'comps') => {
    setAiPitchLoading(kind);
    try {
      const castLine = activeBook.characters
        .slice(0, 5)
        .map((c) => `${c.name} (${c.role}): ${c.tagline}`)
        .join('; ');
      const chSummary = activeBook.chapters
        .slice(0, 4)
        .map((c) => `Ch.${c.number} ${c.title}: ${c.synopsis || ''}`)
        .join(' | ');
      const prompt =
        kind === 'blurb'
          ? `Create polished publishing portfolio copy for this novel.
Return STRICT JSON: {"logline":"1 magnetic sentence (max 30 words)","backCoverBlurb":"110-140 word dramatic back-cover jacket blurb with stakes","pitchDeckNote":"2-sentence agent elevator hook"}

TITLE: ${activeBook.title} (${activeBook.genre})
SUBTITLE: ${activeBook.subtitle}
CAST: ${castLine || 'Not specified'}
SYNOPSIS NOTES: ${chSummary || activeBook.metadata.logline || 'Literary novel in progress'}`
          : `Suggest positioning metadata for this novel.
Return STRICT JSON: {"themes":["theme 1","theme 2","theme 3","theme 4"],"compTitles":["Comp Title 1 by Author","Comp Title 2 by Author","Comp Title 3 by Author","Comp Title 4 by Author"],"targetAudience":"short phrase"}

TITLE: ${activeBook.title} (${activeBook.genre})
LOGLINE: ${activeBook.metadata.logline || activeBook.subtitle}
CAST: ${castLine || 'Not specified'}`;

      const r = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          model: aiSettings.geminiModel || 'gemini-3.5-flash-lite',
          autoRotate: true,
          jsonMode: true,
          systemPrompt: 'You are an expert literary agent and publishing director. Return strict JSON only.',
          prompt,
        }),
      });
      const data = await r.json();
      if (!r.ok || !data?.text) throw new Error(data?.raw?.error?.message || data?.error || `HTTP ${r.status}`);
      const parsed = safeParseJson(String(data.text));
      if (kind === 'blurb') {
        updateBook(activeBook.id, {
          pitchDeckNote: parsed.pitchDeckNote || activeBook.pitchDeckNote,
          metadata: {
            logline: parsed.logline || activeBook.metadata.logline,
            backCoverBlurb: parsed.backCoverBlurb || activeBook.metadata.backCoverBlurb,
          },
        });
        pushToast(`Updated logline, blurb & pitch hook via ${data.model}.`, 'success');
      } else {
        updateBook(activeBook.id, {
          portfolioThemes: Array.isArray(parsed.themes) ? parsed.themes.slice(0, 6) : activeBook.portfolioThemes,
          metadata: {
            compTitles: Array.isArray(parsed.compTitles) ? parsed.compTitles.slice(0, 6) : activeBook.metadata.compTitles,
            targetAudience: parsed.targetAudience || activeBook.metadata.targetAudience,
          },
        });
        pushToast(`Suggested themes & comp titles via ${data.model}.`, 'success');
      }
    } catch (err) {
      pushToast(`AI portfolio copy failed: ${err instanceof Error ? err.message : 'Error'}`, 'warning');
    } finally {
      setAiPitchLoading(null);
    }
  };

  return (
    <div className="p-5 lg:p-8 max-w-[1440px] mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionEyebrow>Imprint Shelf & Identity Studio</SectionEyebrow>
          <h2 className="font-display text-4xl font-semibold text-ink leading-tight">Book Portfolios</h2>
          <p className="text-xs text-ink-muted mt-1">
            Organize multiple manuscripts, customize jacket art & themes, craft positioning pitches, and manage editions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportJson(f);
              e.target.value = '';
            }}
          />
          <Button size="sm" variant="outline" onClick={() => useStudioToolsStore.getState().openImportModal('book')}>
            <FileUp className="w-3.5 h-3.5" /> Import Book
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              openCompanion({
                mode: 'publicist',
                prompt: `Critique the positioning, logline, and comp titles for "${activeBook.title}" and suggest 2 ways to make it irresistible to agents.`,
              })
            }
          >
            <Sparkles className="w-3.5 h-3.5" /> Ask Muse
          </Button>
          <Button size="sm" variant="primary" onClick={() => setNewModalOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> New Book Portfolio
          </Button>
        </div>
      </div>

      {/* Portfolio Shelf Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {books.map((b) => {
          const isSelected = b.id === activeBook.id;
          const words = b.chapters.reduce((a, c) => a + countWords(c.content), 0);
          const prog = Math.min(100, Math.round((words / Math.max(1, b.targetTotalWords)) * 100));
          const stMeta = PORTFOLIO_STATUSES.find((s) => s.id === (b.portfolioStatus || 'drafting')) || PORTFOLIO_STATUSES[1];
          return (
            <div
              key={b.id}
              onClick={() => selectBook(b.id)}
              className={`tactile-card rounded-2xl border p-4 cursor-pointer transition-all flex gap-4 ${
                isSelected
                  ? 'bg-surface border-accent/55 shadow-editorial ring-1 ring-accent/20'
                  : 'bg-surface/75 border-line hover:border-line-strong'
              }`}
            >
              <div className="w-24 shrink-0">
                <VelocityTiltCard maxTilt={5}>
                  <BookJacketPreview book={b} compact />
                </VelocityTiltCard>
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <Badge variant={stMeta.badge}>{stMeta.label}</Badge>
                    <div className="flex items-center gap-1">
                      {isSelected && <Badge variant="accent">Active</Badge>}
                      <LiquidHeartButton
                        variant="bookmark"
                        active={heartedIds.includes(`book:${b.id}`)}
                        onToggle={() => toggleHeart(`book:${b.id}`)}
                        size="sm"
                      />
                    </div>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-ink leading-tight truncate">{b.title}</h3>
                  <p className="text-[11px] text-ink-muted truncate">{b.genre} · {b.metadata.authorName}</p>
                  <div className="pt-1 space-y-1">
                    <div className="flex justify-between text-[10px] text-ink-muted tabular-nums">
                      <span>{words.toLocaleString()} w</span>
                      <span>{prog}% of {(b.targetTotalWords / 1000).toFixed(0)}k</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.max(4, prog)}%`, backgroundColor: b.metadata.coverThemeColor || '#9a342d' }}
                      />
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap" onClick={(e) => e.stopPropagation()}>
                  <Button
                    size="sm"
                    variant={isSelected ? 'primary' : 'outline'}
                    onClick={() => {
                      selectBook(b.id);
                      setActiveNav('manuscript');
                    }}
                  >
                    <BookOpen className="w-3 h-3" /> Open
                  </Button>
                  <button
                    onClick={() => duplicateBook(b.id)}
                    className="p-1.5 rounded-lg border border-line bg-canvas hover:bg-subtle text-ink-secondary hover:text-ink"
                    title="Duplicate portfolio"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      exportJsonBackup(b);
                      pushToast(`Exported "${b.title}" JSON backup.`, 'success');
                    }}
                    className="p-1.5 rounded-lg border border-line bg-canvas hover:bg-subtle text-ink-secondary hover:text-ink"
                    title="Export portfolio backup JSON"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {books.length > 1 && (
                    <HoldToConfirmButton
                      size="icon"
                      variant="outline"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      label={`Hold to delete ${b.title}`}
                      title="Press and hold to delete portfolio"
                      onConfirm={() => setConfirmDeleteId(b.id)}
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Portfolio Live Customizer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Live Jacket Studio */}
        <Panel className="xl:col-span-4 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <SectionEyebrow>Live Jacket Designer</SectionEyebrow>
              <h3 className="font-display text-2xl font-semibold text-ink truncate">{activeBook.title}</h3>
            </div>
            <Palette className="w-4 h-4 text-accent shrink-0" />
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setCoverDrag(true);
            }}
            onDragLeave={() => setCoverDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setCoverDrag(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleCoverUpload(f);
            }}
            className={`relative rounded-2xl p-6 flex items-center justify-center bg-canvas border-2 border-dashed transition-colors ${
              coverDrag ? 'border-accent bg-accent-soft/20' : 'border-line'
            }`}
          >
            <div className="w-48">
              <BookJacketPreview book={activeBook} />
            </div>
          </div>

          <div className="flex gap-2">
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleCoverUpload(f);
                e.target.value = '';
              }}
            />
            <Button size="sm" variant="primary" className="flex-1" onClick={() => coverInputRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" /> Upload Cover Art
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                updateBook(activeBook.id, { metadata: { coverUrl: STUDIO_ASSETS.cover } });
                pushToast('Reset cover image to studio default.', 'info');
              }}
              title="Reset cover image"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          </div>

          {/* Jacket Style Selector */}
          <div className="space-y-2">
            <SectionEyebrow>Jacket Layout Style</SectionEyebrow>
            <div className="grid grid-cols-2 gap-2">
              {JACKET_STYLES.map((st) => {
                const active = (activeBook.coverStyle || 'photo_overlay') === st.id;
                return (
                  <button
                    key={st.id}
                    onClick={() => updateBook(activeBook.id, { coverStyle: st.id })}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      active ? 'border-accent bg-accent-soft/30 shadow-xs' : 'border-line bg-canvas hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-ink">
                      <span>{st.label}</span>
                      {active && <Check className="w-3 h-3 text-accent" />}
                    </div>
                    <div className="text-[10px] text-ink-muted mt-0.5 leading-snug">{st.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Palette Accent Swatches */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <SectionEyebrow>Portfolio Accent Color</SectionEyebrow>
              <span className="font-mono text-[10px] text-ink-muted">{activeBook.metadata.coverThemeColor}</span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {ACCENT_SWATCHES.map((sw) => {
                const active = (activeBook.metadata.coverThemeColor || '').toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.hex}
                    onClick={() => updateBook(activeBook.id, { metadata: { coverThemeColor: sw.hex } })}
                    title={sw.name}
                    className={`w-6 h-6 rounded-full border-2 transition-transform shrink-0 ${
                      active ? 'border-ink scale-110 shadow-sm' : 'border-white/70 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
              <label
                className="relative w-6 h-6 rounded-full overflow-hidden border border-black/20 cursor-pointer shrink-0 hover:scale-105 transition-transform"
                title="Custom hex color"
                style={{ background: 'conic-gradient(#e11d48, #f59e0b, #10b981, #3b82f6, #8b5cf6, #e11d48)' }}
              >
                <input
                  type="color"
                  value={activeBook.metadata.coverThemeColor || '#9a342d'}
                  onChange={(e) => updateBook(activeBook.id, { metadata: { coverThemeColor: e.target.value } })}
                  className="absolute inset-0 w-10 h-10 -top-2 -left-2 opacity-0 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </Panel>

        {/* Right Customizer Forms */}
        <Panel className="xl:col-span-8 p-6 space-y-5">
          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1 p-1 bg-subtle rounded-xl border border-line">
              {[
                { id: 'identity' as const, label: 'Identity & Details', icon: Palette },
                { id: 'pitch' as const, label: 'Pitch, Blurb & Comps', icon: Megaphone },
                { id: 'structure' as const, label: 'Edition & Metrics', icon: Layers },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={`relative flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      active ? 'text-ink' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="portfolio-tab-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                        className="absolute inset-0 bg-surface rounded-lg shadow-sm border border-line"
                      />
                    )}
                    <Icon className="relative z-10 w-3.5 h-3.5" />
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-ink-muted">Auto-saved to browser & reflected across Dashboard & Exports</span>
          </div>

          {tab === 'identity' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Book Title</label>
                <input
                  value={activeBook.title}
                  onChange={(e) => updateBook(activeBook.id, { title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-line text-sm font-display font-semibold text-ink"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Subtitle / Tagline</label>
                <input
                  value={activeBook.subtitle}
                  onChange={(e) => updateBook(activeBook.id, { subtitle: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Author Name</label>
                <input
                  value={activeBook.metadata.authorName}
                  onChange={(e) => updateBook(activeBook.id, { metadata: { authorName: e.target.value } })}
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Genre / Category</label>
                <input
                  value={activeBook.genre}
                  onChange={(e) => updateBook(activeBook.id, { genre: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Series Name</label>
                <input
                  value={activeBook.metadata.seriesName}
                  onChange={(e) => updateBook(activeBook.id, { metadata: { seriesName: e.target.value } })}
                  placeholder="Leave blank for standalone"
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Series Volume #</label>
                <input
                  value={activeBook.metadata.seriesVolume}
                  onChange={(e) => updateBook(activeBook.id, { metadata: { seriesVolume: e.target.value } })}
                  placeholder="e.g. Book 1"
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Imprint / Publisher</label>
                <input
                  value={activeBook.metadata.imprint}
                  onChange={(e) => updateBook(activeBook.id, { metadata: { imprint: e.target.value } })}
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Edition Label</label>
                <input
                  value={activeBook.metadata.edition}
                  onChange={(e) => updateBook(activeBook.id, { metadata: { edition: e.target.value } })}
                  placeholder="First Edition"
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Portfolio Status</label>
                <select
                  value={activeBook.portfolioStatus || 'drafting'}
                  onChange={(e) =>
                    updateBook(activeBook.id, {
                      portfolioStatus: e.target.value as BookProject['portfolioStatus'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                >
                  {PORTFOLIO_STATUSES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Target Publication Date</label>
                <input
                  type="date"
                  value={activeBook.metadata.pubDate}
                  onChange={(e) => updateBook(activeBook.id, { metadata: { pubDate: e.target.value } })}
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                />
              </div>
              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">Target Word Count</label>
                  <span className="text-xs font-mono text-ink-secondary tabular-nums">
                    {bookWords.toLocaleString()} / {activeBook.targetTotalWords.toLocaleString()} w ({pct}%)
                  </span>
                </div>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={activeBook.targetTotalWords}
                  onChange={(e) =>
                    updateBook(activeBook.id, { targetTotalWords: Math.max(1000, Number(e.target.value) || 80000) })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink tabular-nums"
                />
              </div>
            </div>
          )}

          {tab === 'pitch' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleAiPitch('blurb')}
                  disabled={aiPitchLoading !== null}
                >
                  {aiPitchLoading === 'blurb' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  AI Generate Logline & Blurb
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleAiPitch('comps')}
                  disabled={aiPitchLoading !== null}
                >
                  {aiPitchLoading === 'comps' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  AI Suggest Comps & Themes
                </Button>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">One-Sentence Logline</label>
                <textarea
                  rows={2}
                  value={activeBook.metadata.logline}
                  onChange={(e) => updateBook(activeBook.id, { metadata: { logline: e.target.value } })}
                  placeholder="When [inciting incident], a [protagonist] must [goal] before [stakes]."
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Back-Cover Blurb</label>
                <textarea
                  rows={4}
                  value={activeBook.metadata.backCoverBlurb}
                  onChange={(e) => updateBook(activeBook.id, { metadata: { backCoverBlurb: e.target.value } })}
                  placeholder="Write dramatic jacket copy that pulls readers in…"
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink leading-relaxed font-serif text-[13.5px]"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Agent Pitch / Query Hook</label>
                <textarea
                  rows={2}
                  value={activeBook.pitchDeckNote || ''}
                  onChange={(e) => updateBook(activeBook.id, { pitchDeckNote: e.target.value })}
                  placeholder="Optional positioning hook for agents, editors, or book proposals…"
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted mb-1">Target Audience</label>
                <input
                  value={activeBook.metadata.targetAudience}
                  onChange={(e) => updateBook(activeBook.id, { metadata: { targetAudience: e.target.value } })}
                  placeholder="e.g. Adult Literary & Speculative Thriller readers"
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                />
              </div>

              {/* Themes chips */}
              <div className="space-y-2">
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">Themes & Tropes</label>
                <div className="flex flex-wrap gap-1.5">
                  {(activeBook.portfolioThemes || []).map((t, i) => (
                    <span
                      key={`${t}-${i}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-accent-soft text-accent text-[11px] font-medium"
                    >
                      {t}
                      <button onClick={() => removeChip('themes', i)} className="hover:text-ink">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={themeDraft}
                    onChange={(e) => setThemeDraft(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addChip('themes', themeDraft, setThemeDraft))}
                    placeholder="Add theme or trope (Enter)…"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
                  />
                  <Button size="sm" variant="outline" onClick={() => addChip('themes', themeDraft, setThemeDraft)}>
                    Add
                  </Button>
                </div>
              </div>

              {/* Comp Titles chips */}
              <div className="space-y-2">
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">Comparable Titles (Comps)</label>
                <div className="flex flex-wrap gap-1.5">
                  {(activeBook.metadata.compTitles || []).map((ct, i) => (
                    <span
                      key={`${ct}-${i}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-subtle border border-line text-ink text-[11px] font-medium"
                    >
                      {ct}
                      <button onClick={() => removeChip('comps', i)} className="text-ink-muted hover:text-danger">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={compDraft}
                    onChange={(e) => setCompDraft(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addChip('comps', compDraft, setCompDraft))}
                    placeholder="e.g. Piranesi by Susanna Clarke…"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
                  />
                  <Button size="sm" variant="outline" onClick={() => addChip('comps', compDraft, setCompDraft)}>
                    Add
                  </Button>
                </div>
              </div>
            </div>
          )}

          {tab === 'structure' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: 'Total Words', value: bookWords.toLocaleString() },
                  { label: 'Chapters / Scenes', value: `${activeBook.chapters.length} / ${bookScenes}` },
                  { label: 'Cast / Codex', value: `${activeBook.characters.length} / ${activeBook.codex.length}` },
                  { label: 'Est. Pages / Spine', value: `${estPages}p · ${spineInches}"` },
                ].map((k) => (
                  <div key={k.label} className="p-3.5 rounded-xl bg-canvas border border-line">
                    <div className="text-[10px] uppercase tracking-wider text-ink-muted">{k.label}</div>
                    <div className="font-display text-2xl font-semibold text-ink mt-1 tabular-nums">{k.value}</div>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-canvas border border-line space-y-3">
                <SectionEyebrow>Portfolio Actions</SectionEyebrow>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="primary" onClick={() => setActiveNav('manuscript')}>
                    <BookOpen className="w-3.5 h-3.5" /> Open Manuscript
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => duplicateBook(activeBook.id)}>
                    <Copy className="w-3.5 h-3.5" /> Duplicate as New Edition
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      exportJsonBackup(activeBook);
                      pushToast('Exported full portfolio JSON backup.', 'success');
                    }}
                  >
                    <Download className="w-3.5 h-3.5" /> Export JSON Backup
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      exportPrintPdf(activeBook);
                      pushToast('Compiled print-ready PDF.', 'success');
                    }}
                  >
                    <Download className="w-3.5 h-3.5" /> Compile Print PDF
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-ink-muted">
                <div className="p-3 rounded-xl bg-subtle/60 border border-line">
                  <div className="font-semibold text-ink mb-0.5">Created</div>
                  {new Date(activeBook.createdAt).toLocaleDateString()}
                </div>
                <div className="p-3 rounded-xl bg-subtle/60 border border-line">
                  <div className="font-semibold text-ink mb-0.5">Last Updated</div>
                  {new Date(activeBook.updatedAt).toLocaleString()}
                </div>
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* Create New Portfolio Modal */}
      <Modal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        title="New Book Portfolio"
        subtitle="Create a fresh manuscript workspace with its own cover, cast, world codex, and editorial pipeline."
      >
        <form onSubmit={handleCreateBook} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Book Title *</label>
            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Salt & Observatory"
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Subtitle / Hook</label>
            <input
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Genre</label>
              <input
                value={newGenre}
                onChange={(e) => setNewGenre(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Target Words</label>
              <input
                type="number"
                min={1000}
                step={1000}
                value={newTarget}
                onChange={(e) => setNewTarget(Number(e.target.value) || 80000)}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Author Name</label>
            <input
              value={newAuthor}
              onChange={(e) => setNewAuthor(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setNewModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Portfolio</Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(confirmDeleteId)}
        onClose={() => setConfirmDeleteId(null)}
        title="Delete Book Portfolio?"
        subtitle="This permanently removes the selected book portfolio from local workspace storage."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-xs text-ink-secondary leading-relaxed">
            Consider exporting a JSON backup first if you may want to re-import{' '}
            <span className="font-semibold text-ink">
              {books.find((b) => b.id === confirmDeleteId)?.title || 'this portfolio'}
            </span>{' '}
            later.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDeleteId(null)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (confirmDeleteId) deleteBook(confirmDeleteId);
                setConfirmDeleteId(null);
              }}
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Portfolio
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
