import React, { useMemo, useState } from 'react';
import { Printer, Download, ChevronLeft, ChevronRight, BookOpen } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { countWords } from '../../data/seedData';
import { computeSpineWidthInches } from '../../lib/isbn';
import { exportPrintHtml } from '../../lib/export/exporters';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';

const TRIM_LABELS: Record<string, string> = {
  '5x8': '5 × 8 in (Digest)',
  '5.5x8.5': '5.5 × 8.5 in (Trade)',
  '6x9': '6 × 9 in (US Trade)',
  a5: '148 × 210 mm (A5)',
  hardcover_6x9: '6 × 9 in (Hardcover)',
};

export const GalleyView: React.FC = () => {
  const book = useActiveBook();
  const updateMetadata = useAppStore((s) => s.updateMetadata);
  const pushToast = useAppStore((s) => s.pushToast);

  const [spreadIndex, setSpreadIndex] = useState(0); // 0 = front matter, 1..n = chapters
  const m = book.metadata;

  const totalWords = useMemo(() => book.chapters.reduce((a, c) => a + countWords(c.content), 0), [book.chapters]);
  // Realistic typeset estimate ~265 words per trade paperback page + 14 front/back matter pages
  const estimatedPages = Math.max(48, Math.round(totalWords / 265) + 14);
  const spineInches = computeSpineWidthInches(estimatedPages, m.paperStock);

  const fontStack =
    m.interiorFont === 'eb_garamond'
      ? '"EB Garamond", Georgia, serif'
      : m.interiorFont === 'lora'
      ? '"Lora", Georgia, serif'
      : m.interiorFont === 'newsreader'
      ? '"Newsreader", Georgia, serif'
      : 'Georgia, serif';

  const paperBg =
    m.paperStock === 'cream' ? '#faf4e6' : m.paperStock === 'groundwood' ? '#efe8d8' : '#ffffff';

  const activeChapter = spreadIndex > 0 ? book.chapters[spreadIndex - 1] : null;
  const paragraphs = (activeChapter?.content || '').split(/\n\s*\n/).filter((p) => p.trim());
  const mid = Math.ceil(paragraphs.length / 2);
  const leftParas = paragraphs.slice(0, mid);
  const rightParas = paragraphs.slice(mid);

  return (
    <div className="flex h-[calc(100vh-3.5rem)] overflow-hidden bg-canvas">
      {/* Left Typesetting Controls */}
      <aside className="no-print w-72 shrink-0 border-r border-line bg-elevated overflow-y-auto p-4 space-y-5">
        <div>
          <SectionEyebrow>Interior Preflight</SectionEyebrow>
          <h3 className="font-display text-2xl font-semibold text-ink">Galley & Typeset</h3>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="p-2.5 rounded-xl bg-surface border border-line text-center">
            <div className="text-[9.5px] uppercase text-ink-muted">Est. Pages</div>
            <div className="font-display text-2xl font-semibold text-ink">{estimatedPages}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-surface border border-line text-center">
            <div className="text-[9.5px] uppercase text-ink-muted">Spine Width</div>
            <div className="font-display text-2xl font-semibold text-ink">{spineInches}"</div>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Trim Size</label>
            <select
              value={m.trimSize}
              onChange={(e) => updateMetadata({ trimSize: e.target.value as any })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
            >
              {Object.entries(TRIM_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>{lbl}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Paper Stock</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['cream', 'white', 'groundwood'] as const).map((stock) => (
                <button
                  key={stock}
                  onClick={() => updateMetadata({ paperStock: stock })}
                  className={`py-1.5 rounded-lg text-[11px] capitalize border ${
                    m.paperStock === stock ? 'border-accent bg-accent-soft text-accent font-semibold' : 'border-line bg-surface text-ink-secondary'
                  }`}
                >
                  {stock}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Body Typeface</label>
            <select
              value={m.interiorFont}
              onChange={(e) => updateMetadata({ interiorFont: e.target.value as any })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
            >
              <option value="eb_garamond">EB Garamond</option>
              <option value="newsreader">Newsreader</option>
              <option value="lora">Lora</option>
              <option value="georgia">Classic Georgia</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between text-[10px] font-semibold uppercase text-ink-muted mb-1">
              <span>Font Size</span>
              <span className="font-mono text-ink">{m.interiorFontSize} pt</span>
            </div>
            <input
              type="range"
              min={9.5}
              max={13}
              step={0.5}
              value={m.interiorFontSize}
              onChange={(e) => updateMetadata({ interiorFontSize: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div>
            <div className="flex justify-between text-[10px] font-semibold uppercase text-ink-muted mb-1">
              <span>Line Leading</span>
              <span className="font-mono text-ink">{m.lineHeight}</span>
            </div>
            <input
              type="range"
              min={1.3}
              max={1.85}
              step={0.05}
              value={m.lineHeight}
              onChange={(e) => updateMetadata({ lineHeight: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-line">
            {[
              { key: 'dropCaps' as const, label: 'Drop Caps on Chapter Openers' },
              { key: 'runningHeaders' as const, label: 'Running Headers & Folios' },
              { key: 'ornamentalBreaks' as const, label: 'Ornamental Dividers (✦)' },
            ].map((opt) => (
              <label key={opt.key} className="flex items-center justify-between text-xs text-ink-secondary cursor-pointer">
                <span>{opt.label}</span>
                <input
                  type="checkbox"
                  checked={m[opt.key]}
                  onChange={(e) => updateMetadata({ [opt.key]: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-3 border-t border-line">
          <Button
            variant="primary"
            size="sm"
            className="w-full"
            onClick={() => {
              exportPrintHtml(book);
              pushToast('Print-ready galley HTML downloaded with @page trim CSS.', 'success');
            }}
          >
            <Download className="w-3.5 h-3.5" /> Export Print HTML
          </Button>
          <Button variant="outline" size="sm" className="w-full" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" /> Print / Save as PDF
          </Button>
        </div>
      </aside>

      {/* Facing-Page Spread Stage */}
      <main className="flex-1 overflow-y-auto p-6 lg:p-10 flex flex-col items-center gap-6 bg-subtle/60">
        {/* Spread Navigation */}
        <div className="no-print flex items-center gap-3 bg-surface border border-line rounded-full px-4 py-1.5 shadow-sm">
          <button
            disabled={spreadIndex === 0}
            onClick={() => setSpreadIndex((i) => Math.max(0, i - 1))}
            className="p-1 text-ink-muted hover:text-ink disabled:opacity-30"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-medium text-ink flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-accent" />
            {spreadIndex === 0 ? 'Front Matter & Title Spread' : `Chapter ${activeChapter?.number}: ${activeChapter?.title}`}
          </span>
          <button
            disabled={spreadIndex >= book.chapters.length}
            onClick={() => setSpreadIndex((i) => Math.min(book.chapters.length, i + 1))}
            className="p-1 text-ink-muted hover:text-ink disabled:opacity-30"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Open Book Spread */}
        <div className="w-full max-w-[920px] grid grid-cols-1 md:grid-cols-2 rounded-2xl overflow-hidden shadow-sheet border border-line-strong text-[#1b1815]">
          {spreadIndex === 0 ? (
            <>
              {/* Verso (Left Page) — Dedication & Copyright */}
              <div className="p-10 lg:p-14 flex flex-col justify-between min-h-[580px] border-r border-black/10" style={{ backgroundColor: paperBg, fontFamily: fontStack }}>
                <div className="text-center pt-16">
                  <div className="italic text-sm text-[#4a4238] leading-relaxed max-w-xs mx-auto">
                    {m.dedication}
                  </div>
                  {m.epigraph && (
                    <div className="mt-14 pt-8 border-t border-black/10 text-xs italic text-[#5e554a] max-w-xs mx-auto leading-relaxed">
                      {m.epigraph}
                    </div>
                  )}
                </div>
                <div className="text-[9.5px] leading-relaxed text-[#6b6256] space-y-1 text-center">
                  <div className="font-semibold uppercase tracking-[0.16em]">{m.imprint}</div>
                  <div>Copyright © {m.copyrightYear} {m.authorName}</div>
                  <div>{m.edition} · ISBN-13: {m.isbn13}</div>
                  <div>{m.rightsTerritory}</div>
                </div>
              </div>

              {/* Recto (Right Page) — Title Page */}
              <div className="p-10 lg:p-14 flex flex-col justify-between items-center text-center min-h-[580px]" style={{ backgroundColor: paperBg, fontFamily: fontStack }}>
                <div className="text-[10px] uppercase tracking-[0.24em] text-[#7a6f62] pt-4">
                  {m.seriesName} {m.seriesVolume ? `· ${m.seriesVolume}` : ''}
                </div>
                <div className="space-y-4">
                  <h1 className="text-4xl lg:text-[42px] font-semibold leading-tight tracking-wide text-[#1a1612]">
                    {m.title}
                  </h1>
                  <div className="italic text-base text-[#5a5146] max-w-xs mx-auto">{m.subtitle}</div>
                  <div className="text-[#9a342d] text-xs tracking-[0.45em] py-2">✦ ✦ ✦</div>
                  <div className="text-sm uppercase tracking-[0.2em] text-[#2c2620]">{m.authorName}</div>
                </div>
                <div className="text-[10px] uppercase tracking-[0.22em] text-[#7a6f62] pb-2">
                  {m.imprint}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Left Verso Page */}
              <div className="p-9 lg:p-12 flex flex-col min-h-[580px] border-r border-black/10" style={{ backgroundColor: paperBg, fontFamily: fontStack }}>
                {m.runningHeaders && (
                  <div className="flex justify-between text-[9px] uppercase tracking-[0.18em] text-[#7a6f62] mb-6">
                    <span>{spreadIndex * 2 + 10}</span>
                    <span>{m.title}</span>
                  </div>
                )}
                <div className="text-center mb-6">
                  <div className="text-[9px] uppercase tracking-[0.24em] text-[#7a6f62]">Chapter {activeChapter?.number}</div>
                  <h2 className="text-2xl font-semibold mt-1 text-[#1a1612]">{activeChapter?.title}</h2>
                  {activeChapter?.subtitle && <div className="italic text-xs text-[#6e6459] mt-0.5">{activeChapter.subtitle}</div>}
                  {m.ornamentalBreaks && <div className="text-[#9a342d] text-[10px] tracking-[0.4em] mt-3">✦ ✦ ✦</div>}
                </div>
                <div className="flex-1 text-justify" style={{ fontSize: `${m.interiorFontSize * 0.92}pt`, lineHeight: m.lineHeight }}>
                  {leftParas.map((p, idx) => (
                    <p
                      key={idx}
                      className={idx === 0 && m.dropCaps ? 'drop-cap mb-0' : idx > 0 ? 'indent-5 mb-0' : 'mb-0'}
                    >
                      {p}
                    </p>
                  ))}
                </div>
              </div>

              {/* Right Recto Page */}
              <div className="p-9 lg:p-12 flex flex-col min-h-[580px]" style={{ backgroundColor: paperBg, fontFamily: fontStack }}>
                {m.runningHeaders && (
                  <div className="flex justify-between text-[9px] uppercase tracking-[0.18em] text-[#7a6f62] mb-6">
                    <span>{activeChapter?.title}</span>
                    <span>{spreadIndex * 2 + 11}</span>
                  </div>
                )}
                <div className="flex-1 text-justify" style={{ fontSize: `${m.interiorFontSize * 0.92}pt`, lineHeight: m.lineHeight }}>
                  {rightParas.length > 0 ? (
                    rightParas.map((p, idx) => (
                      <p key={idx} className={idx > 0 ? 'indent-5 mb-0' : 'mb-0'}>
                        {p}
                      </p>
                    ))
                  ) : (
                    <div className="italic text-xs text-[#7a6f62] text-center mt-24">— End of Chapter Draft —</div>
                  )}
                </div>
                <div className="text-center text-[10px] text-[#7a6f62] pt-4">
                  <Badge variant="outline" className="text-[#6e6459] border-black/15">
                    {TRIM_LABELS[m.trimSize]}
                  </Badge>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
