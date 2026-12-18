import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, GripVertical, ExternalLink, Maximize2, Layers } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { countWords, getCharacterDisplayName, PIPELINE_STAGES, STAGE_COLOR_MAP } from '../../data/seedData';
import { SCENE_LABEL_COLORS } from '../../lib/scenes';
import { Badge, Button, SectionEyebrow } from '../ui/Primitives';
import { ChapterStatus } from '../../types';

interface CorkboardViewProps {
  onOpenSceneInEditor: (chapterId: string, sceneId: string) => void;
}

export const CorkboardView: React.FC<CorkboardViewProps> = ({ onOpenSceneInEditor }) => {
  const book = useActiveBook();
  const updateScene = useAppStore((s) => s.updateScene);
  const createScene = useAppStore((s) => s.createScene);
  const createChapter = useAppStore((s) => s.createChapter);
  const moveScene = useAppStore((s) => s.moveScene);
  const updateChapter = useAppStore((s) => s.updateChapter);

  const [filterChapterId, setFilterChapterId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [cardSize, setCardSize] = useState<'compact' | 'standard' | 'large'>('standard');
  const [dragState, setDragState] = useState<{ fromCh: string; sceneId: string } | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  const gridCols =
    cardSize === 'compact'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
      : cardSize === 'large'
      ? 'grid-cols-1 xl:grid-cols-2'
      : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3';

  const visibleChapters = book.chapters.filter((ch) => filterChapterId === 'all' || ch.id === filterChapterId);

  return (
    <div className="flex-1 overflow-y-auto corkboard-surface p-5 lg:p-7 space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface/90 backdrop-blur border border-line rounded-2xl px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 pr-2 border-r border-line">
            <Layers className="w-4 h-4 text-accent" />
            <span className="text-xs font-semibold text-ink">Corkboard</span>
          </div>

          <select
            value={filterChapterId}
            onChange={(e) => setFilterChapterId(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
          >
            <option value="all">All Chapters ({book.chapters.length})</option>
            {book.chapters.map((c) => (
              <option key={c.id} value={c.id}>
                Ch. {c.number}: {c.title}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
          >
            <option value="all">All Statuses</option>
            {PIPELINE_STAGES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </select>

          <div className="flex p-0.5 bg-subtle rounded-lg border border-line text-[11px]">
            {(['compact', 'standard', 'large'] as const).map((sz) => (
              <button
                key={sz}
                onClick={() => setCardSize(sz)}
                className={`px-2 py-1 rounded-md capitalize transition-colors ${
                  cardSize === sz ? 'bg-surface text-ink font-medium shadow-sm' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-ink-muted hidden md:inline">
            Drag index cards between scenes or chapters to restructure
          </span>
          <Button size="sm" variant="primary" onClick={() => createChapter()}>
            <Plus className="w-3.5 h-3.5" /> New Chapter
          </Button>
        </div>
      </div>

      {/* Chapter Corkboard Sections */}
      {visibleChapters.map((ch) => {
        const scenes = (ch.scenes || []).filter((s) => filterStatus === 'all' || s.status === filterStatus);
        const chapterWords = (ch.scenes || []).reduce((a, s) => a + countWords(s.content), 0);
        return (
          <section key={ch.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-3 h-3 rounded-full ring-2 ring-surface shadow-sm"
                  style={{ backgroundColor: ch.labelColor || STAGE_COLOR_MAP[ch.status] }}
                />
                <SectionEyebrow>{ch.partTitle} · Ch. {String(ch.number).padStart(2, '0')}</SectionEyebrow>
                <input
                  value={ch.title}
                  onChange={(e) => updateChapter(ch.id, { title: e.target.value })}
                  className="font-display text-2xl font-semibold text-ink bg-transparent outline-none"
                />
                <Badge variant="outline">{chapterWords.toLocaleString()} w</Badge>
              </div>
              <Button size="sm" variant="outline" onClick={() => createScene(ch.id)}>
                <Plus className="w-3.5 h-3.5" /> Add Scene Card
              </Button>
            </div>

            <div className={`grid ${gridCols} gap-4`}>
              {scenes.map((sc, idx) => {
                const wc = countWords(sc.content);
                const pct = Math.min(100, Math.round((wc / Math.max(1, sc.targetWords)) * 100));
                const pov = book.characters.find((c) => c.id === sc.povCharacterId);
                const dropKey = `${ch.id}:${sc.id}`;
                const isDropTarget = dropTargetKey === dropKey;

                return (
                  <motion.div
                    layout
                    key={sc.id}
                    draggable
                    onDragStart={() => setDragState({ fromCh: ch.id, sceneId: sc.id })}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dropTargetKey !== dropKey) setDropTargetKey(dropKey);
                    }}
                    onDragLeave={() => {
                      if (dropTargetKey === dropKey) setDropTargetKey(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragState) {
                        moveScene(dragState.fromCh, dragState.sceneId, ch.id, idx);
                      }
                      setDragState(null);
                      setDropTargetKey(null);
                    }}
                    onDragEnd={() => {
                      setDragState(null);
                      setDropTargetKey(null);
                    }}
                    onDoubleClick={() => onOpenSceneInEditor(ch.id, sc.id)}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.24) }}
                    className={`tactile-card relative rounded-2xl bg-paper border border-line shadow-editorial overflow-hidden flex flex-col cursor-grab active:cursor-grabbing ${
                      isDropTarget ? 'drop-target-active' : ''
                    } ${dragState?.sceneId === sc.id ? 'opacity-50 scale-95' : ''}`}
                  >
                    {/* Top colored label strip & pushpin */}
                    <div
                      className="h-2 w-full shrink-0"
                      style={{ backgroundColor: sc.labelColor || STAGE_COLOR_MAP[sc.status] }}
                    />
                    <div className="absolute top-3.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border border-black/15 shadow-sm" style={{ backgroundColor: sc.labelColor || '#9a342d' }} />

                    {/* Index card ruled body */}
                    <div className="p-4 pt-5 flex-1 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 text-[10px] font-mono text-ink-muted">
                          <GripVertical className="w-3 h-3 opacity-50" />
                          <span>{String(ch.number).padStart(2, '0')}.{idx + 1}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <select
                            value={sc.labelColor}
                            onChange={(e) => updateScene(ch.id, sc.id, { labelColor: e.target.value })}
                            onClick={(e) => e.stopPropagation()}
                            title="Card label color"
                            className="appearance-none w-3.5 h-3.5 rounded-full border border-black/15 cursor-pointer text-[0px] shrink-0 shadow-sm"
                            style={{ backgroundColor: sc.labelColor }}
                          >
                            {SCENE_LABEL_COLORS.map((col) => (
                              <option key={col.id} value={col.id}>
                                {col.name}
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenSceneInEditor(ch.id, sc.id);
                            }}
                            title="Open scene in editor"
                            className="p-1 rounded hover:bg-subtle text-ink-muted hover:text-accent transition-colors"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <input
                        value={sc.title}
                        onChange={(e) => updateScene(ch.id, sc.id, { title: e.target.value })}
                        className="font-display text-lg font-semibold text-ink bg-transparent outline-none border-b border-dashed border-line pb-1"
                        placeholder="Scene Title"
                      />

                      <textarea
                        rows={cardSize === 'compact' ? 2 : cardSize === 'large' ? 5 : 3}
                        value={sc.summary}
                        onChange={(e) => updateScene(ch.id, sc.id, { summary: e.target.value })}
                        placeholder="Synopsis, beat goal, conflict, turn…"
                        className="w-full text-[11.5px] leading-relaxed text-ink-secondary bg-transparent outline-none resize-none flex-1"
                      />

                      {/* Footer Meta */}
                      <div className="pt-2 border-t border-line/70 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {pov?.portraitUrl && (
                              <img src={pov.portraitUrl} alt={pov.name} className="w-4 h-4 rounded-full object-cover border border-line" />
                            )}
                            <span className="truncate text-ink-muted font-medium">
                              {pov ? getCharacterDisplayName(pov.name) : 'No POV'}
                            </span>
                          </div>
                          <select
                            value={sc.status}
                            onChange={(e) => updateScene(ch.id, sc.id, { status: e.target.value as ChapterStatus })}
                            className="px-1.5 py-0.5 rounded bg-subtle text-[9.5px] font-semibold text-ink border border-line"
                          >
                            {PIPELINE_STAGES.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.short}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-subtle overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${Math.max(4, pct)}%`, backgroundColor: sc.labelColor || 'var(--accent)' }}
                            />
                          </div>
                          <span className="text-[10px] font-mono tabular-nums text-ink-muted shrink-0">
                            {wc}/{sc.targetWords}w
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}

              {/* Drop slot / Add card */}
              <button
                onClick={() => createScene(ch.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetKey(`${ch.id}:end`);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragState) moveScene(dragState.fromCh, dragState.sceneId, ch.id, (ch.scenes || []).length);
                  setDragState(null);
                  setDropTargetKey(null);
                }}
                className={`min-h-[168px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 text-ink-muted hover:text-accent hover:border-accent/50 hover:bg-surface/50 transition-all ${
                  dropTargetKey === `${ch.id}:end` ? 'drop-target-active bg-accent-soft/30' : 'border-line-strong/60'
                }`}
              >
                {dragState ? (
                  <>
                    <Maximize2 className="w-5 h-5 text-accent" />
                    <span className="text-xs font-medium text-accent">Drop scene at end of Ch. {ch.number}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-5 h-5" />
                    <span className="text-xs font-medium">New Scene Card</span>
                  </>
                )}
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
};
