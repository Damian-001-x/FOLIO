import React, { useState } from 'react';
import { Plus, Trash2, MapPin, Shield, Sparkles, Gem, Landmark, Clock, BookA, Check, ImagePlus, X, Upload } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { CodexCategory } from '../../types';
import { compressUploadedImage } from '../../lib/colorExtract';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';

const CAT_META: Record<CodexCategory, { label: string; icon: any; color: string }> = {
  location: { label: 'Locations', icon: MapPin, color: '#3b6d9c' },
  faction: { label: 'Factions', icon: Shield, color: '#9a342d' },
  system: { label: 'Magic & Systems', icon: Sparkles, color: '#2b7a78' },
  artifact: { label: 'Artifacts', icon: Gem, color: '#a87528' },
  culture: { label: 'Culture', icon: Landmark, color: '#b4692c' },
  history: { label: 'History', icon: Clock, color: '#8b3a62' },
  glossary: { label: 'Glossary', icon: BookA, color: '#2e6a4f' },
};

export const CodexView: React.FC = () => {
  const book = useActiveBook();
  const activeCodexId = useAppStore((s) => s.activeCodexId);
  const selectCodex = useAppStore((s) => s.selectCodex);
  const createCodexEntry = useAppStore((s) => s.createCodexEntry);
  const updateCodexEntry = useAppStore((s) => s.updateCodexEntry);
  const deleteCodexEntry = useAppStore((s) => s.deleteCodexEntry);

  const [filterCat, setFilterCat] = useState<'all' | CodexCategory>('all');
  const [search, setSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<CodexCategory>('location');
  const [newTag, setNewTag] = useState('');
  const pushToast = useAppStore((s) => s.pushToast);

  const visible = book.codex.filter((e) => {
    if (filterCat !== 'all' && e.category !== filterCat) return false;
    if (search.trim() && !`${e.name} ${e.summary} ${e.tags.join(' ')}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const entry = book.codex.find((e) => e.id === activeCodexId) || visible[0] || book.codex[0];

  return (
    <div className="flex h-[calc(100vh-3.5rem)] overflow-hidden bg-canvas">
      {/* Left Entry Browser */}
      <aside className="w-80 shrink-0 border-r border-line bg-elevated flex flex-col">
        <div className="p-3.5 border-b border-line space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <SectionEyebrow>Worldbuilding Codex ({book.codex.length})</SectionEyebrow>
            <button
              type="button"
              onClick={() => useStudioToolsStore.getState().openImportModal('codex')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-line bg-surface text-ink-secondary text-[10.5px] font-medium hover:text-accent hover:border-accent/40 transition-colors"
              title="Import codex entries from CSV or JSON"
            >
              <Upload className="w-3 h-3" /> Import
            </button>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search lore, rules, terms…"
            className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
          />
          <div className="flex gap-1.5">
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New entry name…" className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
            <select value={newCat} onChange={(e) => setNewCat(e.target.value as CodexCategory)} className="w-24 px-1.5 py-1.5 rounded-lg bg-canvas border border-line text-[11px] text-ink">
              {(Object.keys(CAT_META) as CodexCategory[]).map((c) => (
                <option key={c} value={c}>{CAT_META[c].label}</option>
              ))}
            </select>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                if (!newName.trim()) return;
                createCodexEntry({
                  name: newName,
                  category: newCat,
                  summary: '',
                  details: '',
                  tags: [],
                  relatedIds: [],
                  color: CAT_META[newCat].color,
                  spellcheckSafe: true,
                });
                setNewName('');
              }}
            >
              <Plus className="w-3.5 h-3.5" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-1 pt-1">
            <button
              onClick={() => setFilterCat('all')}
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${filterCat === 'all' ? 'bg-accent text-accent-ink' : 'bg-subtle text-ink-muted hover:text-ink'}`}
            >
              All
            </button>
            {(Object.keys(CAT_META) as CodexCategory[]).map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterCat(cat)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${filterCat === cat ? 'bg-accent text-accent-ink' : 'bg-subtle text-ink-muted hover:text-ink'}`}
              >
                {CAT_META[cat].label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {visible.map((item) => {
            const Meta = CAT_META[item.category];
            const Icon = Meta.icon;
            const active = item.id === entry?.id;
            return (
              <button
                key={item.id}
                onClick={() => selectCodex(item.id)}
                className={`w-full text-left p-3 rounded-xl border transition-all ${
                  active ? 'bg-surface border-accent/45 shadow-sm' : 'border-transparent hover:bg-subtle/70'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg flex items-center justify-center text-white shrink-0" style={{ backgroundColor: item.color }}>
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-ink truncate">{item.name}</div>
                    <div className="text-[10px] text-ink-muted uppercase tracking-wider">{Meta.label}</div>
                  </div>
                </div>
                {item.summary && <p className="text-[11px] text-ink-secondary line-clamp-2 mt-1.5 leading-snug">{item.summary}</p>}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Editor */}
      {!entry ? (
        <div className="flex-1 flex items-center justify-center text-sm text-ink-muted">Select or add a World Codex entry.</div>
      ) : (
        <main className="flex-1 overflow-y-auto p-6 lg:p-10 max-w-4xl space-y-6 animate-fade-in">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="accent" className="capitalize">{entry.category}</Badge>
                {entry.spellcheckSafe && <Badge variant="sage"><Check className="w-3 h-3" /> Dictionary-Safe</Badge>}
                {entry.era && <Badge variant="outline">{entry.era}</Badge>}
              </div>
              <input
                value={entry.name}
                onChange={(e) => updateCodexEntry(entry.id, { name: e.target.value })}
                className="w-full font-display text-4xl font-semibold text-ink bg-transparent outline-none"
              />
            </div>
            <Button variant="danger" size="sm" onClick={() => deleteCodexEntry(entry.id)}>
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>

          <Panel className="p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Category</label>
                <select
                  value={entry.category}
                  onChange={(e) => updateCodexEntry(entry.id, { category: e.target.value as CodexCategory, color: CAT_META[e.target.value as CodexCategory].color })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
                >
                  {(Object.keys(CAT_META) as CodexCategory[]).map((c) => (
                    <option key={c} value={c}>{CAT_META[c].label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Pronunciation</label>
                <input value={entry.pronunciation || ''} onChange={(e) => updateCodexEntry(entry.id, { pronunciation: e.target.value })} placeholder="e.g. vay-LOH-rah" className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Era / Date</label>
                <input value={entry.era || ''} onChange={(e) => updateCodexEntry(entry.id, { era: e.target.value })} placeholder="e.g. 1872" className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">One-Line Canon Summary</label>
              <input value={entry.summary} onChange={(e) => updateCodexEntry(entry.id, { summary: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink" />
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Detailed Encyclopedia Entry & Hard Rules</label>
              <textarea rows={7} value={entry.details} onChange={(e) => updateCodexEntry(entry.id, { details: e.target.value })} className="w-full px-4 py-3 rounded-xl bg-canvas border border-line font-serif text-base text-ink leading-relaxed" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-line">
              <div>
                <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Research Notes & Citations</label>
                <textarea rows={3} value={entry.researchNotes || ''} onChange={(e) => updateCodexEntry(entry.id, { researchNotes: e.target.value })} placeholder="Historical facts, maps, archival sources, sensory notes…" className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink leading-relaxed" />
                <input value={entry.sourceUrl || ''} onChange={(e) => updateCodexEntry(entry.id, { sourceUrl: e.target.value })} placeholder="Reference URL (optional)…" className="mt-2 w-full px-3 py-1.5 rounded-lg bg-canvas border border-line font-mono text-[11px] text-ink" />
              </div>
              <div className="space-y-2">
                <label className="block text-[10px] font-semibold uppercase text-ink-muted">Visual Reference / Map Plate</label>
                {entry.imageUrl ? (
                  <div className="relative rounded-xl overflow-hidden border border-line h-32">
                    <img src={entry.imageUrl} alt={entry.name} className="w-full h-full object-cover" />
                    <button onClick={() => updateCodexEntry(entry.id, { imageUrl: undefined })} className="absolute top-2 right-2 p-1 rounded-full bg-black/60 text-white hover:bg-black">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <label className="h-32 rounded-xl border-2 border-dashed border-line flex flex-col items-center justify-center gap-1.5 text-ink-muted hover:border-accent hover:text-accent cursor-pointer transition-colors">
                    <ImagePlus className="w-5 h-5" />
                    <span className="text-[11px]">Attach photo, map, or inspiration plate</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const dataUrl = await compressUploadedImage(f, 800, 0.8);
                          updateCodexEntry(entry.id, { imageUrl: dataUrl });
                          pushToast('Attached reference plate to Codex entry.', 'success');
                        } catch {
                          pushToast('Could not read image file.', 'error');
                        }
                      }}
                    />
                  </label>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line">
              <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={entry.spellcheckSafe}
                  onChange={(e) => updateCodexEntry(entry.id, { spellcheckSafe: e.target.checked })}
                  className="rounded accent-[var(--accent)]"
                />
                Protect term in custom proofreading dictionary
              </label>

              <div className="flex items-center gap-1.5 flex-wrap">
                {entry.tags.map((t, i) => (
                  <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brass-soft text-brass text-[10.5px] font-medium">
                    #{t}
                    <button onClick={() => updateCodexEntry(entry.id, { tags: entry.tags.filter((_, idx) => idx !== i) })} className="opacity-70 hover:opacity-100">
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
                <input
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newTag.trim()) {
                      updateCodexEntry(entry.id, { tags: [...entry.tags, newTag.trim()] });
                      setNewTag('');
                    }
                  }}
                  placeholder="+ tag"
                  className="w-16 px-2 py-0.5 rounded-full bg-canvas border border-line text-[10.5px] text-ink"
                />
              </div>
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionEyebrow className="mb-2">Manuscript Appearances</SectionEyebrow>
            <div className="flex flex-wrap gap-2">
              {book.chapters
                .filter((ch) => ch.content.toLowerCase().includes(entry.name.toLowerCase().replace(/^the\s+/, '')))
                .map((ch) => (
                  <Badge key={ch.id} variant="outline">Ch. {ch.number}: {ch.title}</Badge>
                ))}
              {book.chapters.filter((ch) => ch.content.toLowerCase().includes(entry.name.toLowerCase().replace(/^the\s+/, ''))).length === 0 && (
                <span className="text-xs text-ink-muted">No direct mentions in current prose yet.</span>
              )}
            </div>
          </Panel>
        </main>
      )}
    </div>
  );
};
