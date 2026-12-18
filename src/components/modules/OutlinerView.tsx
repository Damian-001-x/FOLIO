import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  GripVertical,
  Plus,
  Trash2,
  ExternalLink,
  ChevronsUpDown,
} from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { countWords, getCharacterDisplayName, PIPELINE_STAGES, STAGE_COLOR_MAP } from '../../data/seedData';
import { SCENE_LABEL_COLORS } from '../../lib/scenes';
import { ChapterStatus } from '../../types';
import { Badge, Button, SectionEyebrow } from '../ui/Primitives';

interface OutlinerViewProps {
  onOpenSceneInEditor: (chapterId: string, sceneId: string) => void;
}

export const OutlinerView: React.FC<OutlinerViewProps> = ({ onOpenSceneInEditor }) => {
  const book = useActiveBook();
  const updateChapter = useAppStore((s) => s.updateChapter);
  const createChapter = useAppStore((s) => s.createChapter);
  const deleteChapter = useAppStore((s) => s.deleteChapter);
  const reorderChapter = useAppStore((s) => s.reorderChapter);
  const createScene = useAppStore((s) => s.createScene);
  const updateScene = useAppStore((s) => s.updateScene);
  const deleteScene = useAppStore((s) => s.deleteScene);
  const moveScene = useAppStore((s) => s.moveScene);

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [dragChId, setDragChId] = useState<string | null>(null);
  const [dragScene, setDragScene] = useState<{ fromCh: string; sceneId: string } | null>(null);
  const [dropId, setDropId] = useState<string | null>(null);

  const totalWords = book.chapters.reduce((a, c) => a + countWords(c.content), 0);
  const totalScenes = book.chapters.reduce((a, c) => a + (c.scenes?.length || 1), 0);
  const totalTarget = book.chapters.reduce((a, c) => a + c.targetWords, 0);

  const toggleAll = () => {
    const anyExpanded = book.chapters.some((c) => !collapsed[c.id]);
    const next: Record<string, boolean> = {};
    book.chapters.forEach((c) => {
      next[c.id] = anyExpanded;
    });
    setCollapsed(next);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-canvas p-5 lg:p-7 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionEyebrow>Hierarchical Book Skeleton</SectionEyebrow>
          <div className="flex items-center gap-3">
            <h3 className="font-display text-3xl font-semibold text-ink">Manuscript Outliner</h3>
            <Badge variant="outline">{book.chapters.length} chapters</Badge>
            <Badge variant="brass">{totalScenes} scenes</Badge>
            <Badge variant="sage">
              {totalWords.toLocaleString()} / {totalTarget.toLocaleString()} w
            </Badge>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={toggleAll}>
            <ChevronsUpDown className="w-3.5 h-3.5" /> Collapse / Expand
          </Button>
          <Button size="sm" variant="primary" onClick={() => createChapter()}>
            <Plus className="w-3.5 h-3.5" /> Add Chapter
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface shadow-editorial overflow-x-auto">
        <table className="w-full min-w-[780px] text-left border-collapse">
          <thead>
            <tr className="border-b border-line bg-elevated text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              <th className="py-3 pl-4 pr-2 w-[25%]">Section / Title</th>
              <th className="py-3 px-2 w-[23%]">Synopsis / Beat Summary</th>
              <th className="py-3 px-2 w-[11%]">POV</th>
              <th className="py-3 px-2 w-[12%]">Status</th>
              <th className="py-3 px-2 w-[9%]">Tension</th>
              <th className="py-3 px-2 w-[13%]">Words / Goal</th>
              <th className="py-3 pl-2 pr-4 w-[7%] text-right">Act</th>
            </tr>
          </thead>
          <tbody>
            {book.chapters.map((ch) => {
              const isCollapsed = !!collapsed[ch.id];
              const chWords = (ch.scenes || []).reduce((a, s) => a + countWords(s.content), 0);
              const chPct = Math.min(100, Math.round((chWords / Math.max(1, ch.targetWords)) * 100));
              const isChDrop = dropId === `ch:${ch.id}`;

              return (
                <React.Fragment key={ch.id}>
                  {/* Chapter Row */}
                  <tr
                    draggable
                    onDragStart={() => {
                      setDragChId(ch.id);
                      setDragScene(null);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropId(`ch:${ch.id}`);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragChId) {
                        reorderChapter(dragChId, ch.id);
                      } else if (dragScene) {
                        moveScene(dragScene.fromCh, dragScene.sceneId, ch.id, 0);
                      }
                      setDragChId(null);
                      setDragScene(null);
                      setDropId(null);
                    }}
                    onDragEnd={() => {
                      setDragChId(null);
                      setDragScene(null);
                      setDropId(null);
                    }}
                    className={`border-b border-line bg-elevated/60 hover:bg-subtle/60 transition-colors ${
                      isChDrop ? 'drop-target-active' : ''
                    }`}
                  >
                    <td className="py-3 pl-3 pr-2">
                      <div className="flex items-center gap-1.5">
                        <GripVertical className="w-3.5 h-3.5 text-ink-muted/60 cursor-grab shrink-0" />
                        <button
                          onClick={() => setCollapsed((p) => ({ ...p, [ch.id]: !p[ch.id] }))}
                          className="p-0.5 text-ink-muted hover:text-ink"
                        >
                          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: ch.labelColor || STAGE_COLOR_MAP[ch.status] }}
                        />
                        <span className="text-[10px] font-mono text-ink-muted shrink-0">CH {String(ch.number).padStart(2, '0')}</span>
                        <input
                          value={ch.title}
                          onChange={(e) => updateChapter(ch.id, { title: e.target.value })}
                          className="font-semibold text-xs text-ink bg-transparent outline-none min-w-0 flex-1"
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        value={ch.synopsis}
                        onChange={(e) => updateChapter(ch.id, { synopsis: e.target.value })}
                        placeholder="Chapter synopsis…"
                        className="w-full text-[11px] text-ink-secondary bg-transparent outline-none"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <select
                        value={ch.povCharacterId || ''}
                        onChange={(e) => updateChapter(ch.id, { povCharacterId: e.target.value || undefined })}
                        className="w-full px-1.5 py-1 rounded bg-surface border border-line text-[11px] text-ink"
                      >
                        <option value="">Omni</option>
                        {book.characters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {getCharacterDisplayName(c.name)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-2">
                      <select
                        value={ch.status}
                        onChange={(e) => updateChapter(ch.id, { status: e.target.value as ChapterStatus })}
                        className="w-full px-1.5 py-1 rounded border border-line text-[10.5px] font-medium text-white"
                        style={{ backgroundColor: STAGE_COLOR_MAP[ch.status] }}
                      >
                        {PIPELINE_STAGES.map((st) => (
                          <option key={st.id} value={st.id} className="bg-surface text-ink">
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={ch.tensionScore}
                          onChange={(e) => updateChapter(ch.id, { tensionScore: Math.min(10, Math.max(1, Number(e.target.value) || 5)) })}
                          className="w-11 px-1.5 py-0.5 rounded bg-surface border border-line font-mono text-[11px] text-ink text-center"
                        />
                        <span className="text-[10px] text-ink-muted">/10</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="text-[10.5px] font-mono tabular-nums text-ink">
                        {chWords.toLocaleString()} / {ch.targetWords.toLocaleString()}
                      </div>
                      <div className="mt-1 h-1 rounded-full bg-subtle overflow-hidden">
                        <div className="h-full bg-accent rounded-full" style={{ width: `${Math.max(3, chPct)}%` }} />
                      </div>
                    </td>
                    <td className="py-2.5 pl-2 pr-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => createScene(ch.id)}
                          title="Add scene to chapter"
                          className="p-1 rounded hover:bg-accent-soft text-ink-muted hover:text-accent"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        {book.chapters.length > 1 && (
                          <button
                            onClick={() => deleteChapter(ch.id)}
                            title="Delete chapter"
                            className="p-1 rounded hover:bg-danger-soft text-ink-muted hover:text-danger"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* Nested Scene Rows */}
                  {!isCollapsed &&
                    (ch.scenes || []).map((sc, sIdx) => {
                      const wc = countWords(sc.content);
                      const pct = Math.min(100, Math.round((wc / Math.max(1, sc.targetWords)) * 100));
                      const isScDrop = dropId === `sc:${ch.id}:${sc.id}`;

                      return (
                        <tr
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
                            setDropId(`sc:${ch.id}:${sc.id}`);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragScene) {
                              moveScene(dragScene.fromCh, dragScene.sceneId, ch.id, sIdx);
                            }
                            setDragScene(null);
                            setDropId(null);
                          }}
                          onDragEnd={() => {
                            setDragScene(null);
                            setDropId(null);
                          }}
                          className={`border-b border-line/60 hover:bg-subtle/40 transition-colors ${
                            isScDrop ? 'drop-target-active' : ''
                          }`}
                        >
                          <td className="py-2 pl-10 pr-2">
                            <div className="flex items-center gap-1.5">
                              <GripVertical className="w-3 h-3 text-ink-muted/50 cursor-grab shrink-0" />
                              <select
                                value={sc.labelColor}
                                onChange={(e) => updateScene(ch.id, sc.id, { labelColor: e.target.value })}
                                className="appearance-none w-2.5 h-2.5 rounded-full border border-black/15 cursor-pointer text-[0px] shrink-0"
                                style={{ backgroundColor: sc.labelColor }}
                                title="Scene label color"
                              >
                                {SCENE_LABEL_COLORS.map((col) => (
                                  <option key={col.id} value={col.id}>
                                    {col.name}
                                  </option>
                                ))}
                              </select>
                              <span className="text-[10px] font-mono text-ink-muted shrink-0">
                                {ch.number}.{sIdx + 1}
                              </span>
                              <input
                                value={sc.title}
                                onChange={(e) => updateScene(ch.id, sc.id, { title: e.target.value })}
                                className="text-xs text-ink-secondary bg-transparent outline-none flex-1 min-w-0"
                              />
                            </div>
                          </td>
                          <td className="py-2 px-2">
                            <input
                              value={sc.summary}
                              onChange={(e) => updateScene(ch.id, sc.id, { summary: e.target.value })}
                              placeholder="Beat summary…"
                              className="w-full text-[11px] text-ink-muted bg-transparent outline-none"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <select
                              value={sc.povCharacterId || ''}
                              onChange={(e) => updateScene(ch.id, sc.id, { povCharacterId: e.target.value || undefined })}
                              className="w-full px-1.5 py-0.5 rounded bg-canvas border border-line text-[10.5px] text-ink"
                            >
                              <option value="">Omni</option>
                              {book.characters.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {getCharacterDisplayName(c.name)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-2">
                            <select
                              value={sc.status}
                              onChange={(e) => updateScene(ch.id, sc.id, { status: e.target.value as ChapterStatus })}
                              className="w-full px-1.5 py-0.5 rounded bg-canvas border border-line text-[10.5px] text-ink-secondary"
                            >
                              {PIPELINE_STAGES.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.short}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-2 font-mono text-[10.5px] text-ink-muted">
                            {sc.tensionScore}/10
                          </td>
                          <td className="py-2 px-2">
                            <div className="flex items-center gap-1.5 text-[10px] font-mono tabular-nums text-ink-muted">
                              <span>{wc}</span>
                              <div className="flex-1 h-1 rounded-full bg-subtle overflow-hidden">
                                <div className="h-full rounded-full" style={{ width: `${Math.max(4, pct)}%`, backgroundColor: sc.labelColor }} />
                              </div>
                            </div>
                          </td>
                          <td className="py-2 pl-2 pr-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => onOpenSceneInEditor(ch.id, sc.id)}
                                title="Edit scene"
                                className="p-1 rounded hover:bg-subtle text-ink-muted hover:text-accent"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </button>
                              {(ch.scenes || []).length > 1 && (
                                <button
                                  onClick={() => deleteScene(ch.id, sc.id)}
                                  title="Delete scene"
                                  className="p-1 rounded hover:bg-danger-soft text-ink-muted hover:text-danger"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
