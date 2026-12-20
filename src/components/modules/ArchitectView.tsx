import React, { useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { motion } from 'framer-motion';
import { CheckCircle2, Circle, Plus, Grid3x3, Activity, ListChecks, GanttChartSquare, Trash2, X, Upload, Sparkles } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { PlotTimelineEvent, StoryFramework } from '../../types';
import { stageAIAuthorContext } from '../../lib/ai/authorContext';
import { Badge, Button, Modal, Panel, SectionEyebrow } from '../ui/Primitives';

const FRAMEWORK_OPTIONS: Array<{ id: StoryFramework; label: string; desc: string }> = [
  { id: 'save_the_cat', label: 'Save the Cat (12 Beats)', desc: 'Commercial pacing arc from Opening Image to Finale.' },
  { id: 'three_act', label: 'Classic Three-Act', desc: 'Clean dramatic structure: Setup, Confrontation, Resolution.' },
  { id: 'heros_journey', label: 'Hero’s Journey', desc: 'Mythic Departure, Initiation, and Return arc.' },
  { id: 'seven_point', label: 'Seven-Point Story', desc: 'Hook, Plot Turns, Pinch Points, Midpoint, Resolution.' },
];

export const ArchitectView: React.FC = () => {
  const book = useActiveBook();
  const setStoryFramework = useAppStore((s) => s.setStoryFramework);
  const toggleBeatComplete = useAppStore((s) => s.toggleBeatComplete);
  const updateBeat = useAppStore((s) => s.updateBeat);
  const addBeat = useAppStore((s) => s.addBeat);
  const updatePlotCell = useAppStore((s) => s.updatePlotCell);
  const addPlotThread = useAppStore((s) => s.addPlotThread);
  const addTimelineEvent = useAppStore((s) => s.addTimelineEvent);
  const updateTimelineEvent = useAppStore((s) => s.updateTimelineEvent);
  const deleteTimelineEvent = useAppStore((s) => s.deleteTimelineEvent);
  const updateChapter = useAppStore((s) => s.updateChapter);
  const selectChapter = useAppStore((s) => s.selectChapter);
  const setActiveNav = useAppStore((s) => s.setActiveNav);

  const [tab, setTab] = useState<'timeline' | 'beats' | 'matrix' | 'pacing'>('timeline');
  const [newBeatLabel, setNewBeatLabel] = useState('');
  const [newBeatAct, setNewBeatAct] = useState('Act II');
  const [newThreadName, setNewThreadName] = useState('');
  const [newThreadColor, setNewThreadColor] = useState('#2b7a78');
  const [timelineFilterChar, setTimelineFilterChar] = useState<string>('all');
  const [dragEventId, setDragEventId] = useState<string | null>(null);
  const [dropCellKey, setDropCellKey] = useState<string | null>(null);
  const [editingEvent, setEditingEvent] = useState<PlotTimelineEvent | null>(null);
  const timelineEvents = book.timelineEvents || [];

  const tensionData = book.chapters.map((c) => ({
    name: `Ch ${c.number}`,
    title: c.title,
    tension: c.tensionScore,
    words: c.content.split(/\s+/).filter(Boolean).length,
  }));

  const completedCount = book.storyBeats.filter((b) => b.completed).length;

  return (
    <div className="p-5 lg:p-8 max-w-[1440px] mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionEyebrow>Narrative Architecture</SectionEyebrow>
          <h2 className="font-display text-4xl font-semibold text-ink leading-tight">Story & Plot Architect</h2>
          <p className="text-xs text-ink-muted mt-1">
            Map beats, threads, and tension. Framework beats are structural prompts; use “Align beats with story” for canon-grounded proposals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-subtle rounded-xl border border-line">
          {[
            { id: 'timeline' as const, label: 'Visual Timeline', icon: GanttChartSquare },
            { id: 'beats' as const, label: 'Beat Sheet', icon: ListChecks },
            { id: 'matrix' as const, label: 'Plot Matrix', icon: Grid3x3 },
            { id: 'pacing' as const, label: 'Tension Curve', icon: Activity },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active ? 'text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="architect-tab-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute inset-0 bg-surface rounded-lg shadow-sm border border-line"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => useStudioToolsStore.getState().openImportModal('beats')}
          >
            <Upload className="w-3.5 h-3.5" /> Import Beats
          </Button>
          <Button size="sm" variant="primary" onClick={() => {
            stageAIAuthorContext(book.id, 'Align the existing story beats with this book’s actual plot and manuscript. Audit each beat against chapter synopses and drafted scenes, then propose only necessary updates to existing beats. Keep the current framework and canon; do not invent plot events, change chapter prose, or delete beats. Ground every proposal in named chapters and preserve the causal order of the story. Leave supported beats unchanged. Each proposal must remain subject to my individual review and approval.');
            setActiveNav('ai-author');
          }}>
            <Sparkles className="w-3.5 h-3.5" /> Align beats with story
          </Button>
        </div>
      </div>

      {/* PLOTTR-GRADE VISUAL SWIMLANE TIMELINE */}
      {tab === 'timeline' && (
        <div className="space-y-4">
          <Panel className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <SectionEyebrow>Swimlane Filter</SectionEyebrow>
              <select
                value={timelineFilterChar}
                onChange={(e) => setTimelineFilterChar(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
              >
                <option value="all">All Characters & Arcs</option>
                {book.characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <Badge variant="outline">{timelineEvents.length} timeline cards</Badge>
              <span className="text-[11px] text-ink-muted hidden md:inline">
                Drag cards across chapters or swimlanes · Click any card to edit
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={newThreadColor}
                onChange={(e) => setNewThreadColor(e.target.value)}
                className="w-7 h-7 rounded cursor-pointer border border-line"
              />
              <input
                value={newThreadName}
                onChange={(e) => setNewThreadName(e.target.value)}
                placeholder="New plotline / arc lane…"
                className="w-44 px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
              />
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  if (!newThreadName.trim()) return;
                  addPlotThread(newThreadName, 'character', newThreadColor);
                  setNewThreadName('');
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Add Lane
              </Button>
            </div>
          </Panel>

          <Panel className="p-4 overflow-x-auto">
            <div className="min-w-[920px] space-y-3">
              {/* Timeline Chapter Columns Header */}
              <div className="grid gap-3" style={{ gridTemplateColumns: `200px repeat(${book.chapters.length}, minmax(185px, 1fr))` }}>
                <div className="p-2.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted flex items-end">
                  Plotlines & Arcs
                </div>
                {book.chapters.map((ch) => (
                  <div key={ch.id} className="p-3 rounded-xl bg-subtle/80 border border-line">
                    <div className="flex items-center justify-between text-[10px] font-mono text-ink-muted">
                      <span>CH {String(ch.number).padStart(2, '0')}</span>
                      <span>T:{ch.tensionScore}/10</span>
                    </div>
                    <div className="text-xs font-semibold text-ink truncate mt-0.5">{ch.title}</div>
                    <div className="text-[10px] text-ink-muted truncate">{ch.timelineLabel}</div>
                  </div>
                ))}
              </div>

              {/* Swimlane Rows */}
              {book.plotThreads.map((thread) => (
                <div
                  key={thread.id}
                  className="grid gap-3 items-stretch"
                  style={{ gridTemplateColumns: `200px repeat(${book.chapters.length}, minmax(185px, 1fr))` }}
                >
                  {/* Lane Header */}
                  <div className="p-3.5 rounded-xl bg-surface border border-line flex flex-col justify-between" style={{ borderLeftWidth: 4, borderLeftColor: thread.color }}>
                    <div>
                      <div className="text-xs font-semibold text-ink leading-snug">{thread.name}</div>
                      <div className="text-[9.5px] uppercase tracking-wider text-ink-muted mt-1">{thread.type} lane</div>
                    </div>
                    <div className="text-[10px] text-ink-muted mt-2">
                      {timelineEvents.filter((e) => e.threadId === thread.id).length} beats
                    </div>
                  </div>

                  {/* Lane × Chapter Drop Cells */}
                  {book.chapters.map((ch) => {
                    const cellKey = `${thread.id}:${ch.id}`;
                    const cellEvents = timelineEvents.filter(
                      (ev) =>
                        ev.threadId === thread.id &&
                        ev.chapterId === ch.id &&
                        (timelineFilterChar === 'all' || ev.characterIds.includes(timelineFilterChar))
                    );
                    const isDrop = dropCellKey === cellKey;
                    return (
                      <div
                        key={cellKey}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dropCellKey !== cellKey) setDropCellKey(cellKey);
                        }}
                        onDragLeave={() => {
                          if (dropCellKey === cellKey) setDropCellKey(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragEventId) {
                            updateTimelineEvent(dragEventId, { threadId: thread.id, chapterId: ch.id });
                          }
                          setDragEventId(null);
                          setDropCellKey(null);
                        }}
                        className={`relative min-h-[108px] p-2 rounded-xl border border-dashed flex flex-col gap-2 transition-all ${
                          isDrop ? 'drop-target-active bg-accent-soft/30' : 'border-line bg-canvas/70'
                        }`}
                      >
                        {/* Subtle connecting swimlane thread rail */}
                        <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-px opacity-25" style={{ backgroundColor: thread.color }} />

                        {cellEvents.map((ev) => (
                          <div
                            key={ev.id}
                            draggable
                            onDragStart={() => setDragEventId(ev.id)}
                            onDragEnd={() => {
                              setDragEventId(null);
                              setDropCellKey(null);
                            }}
                            onClick={() => setEditingEvent(ev)}
                            className="tactile-card relative z-10 p-2.5 rounded-lg bg-surface border border-line shadow-sm cursor-grab active:cursor-grabbing text-left"
                            style={{ borderTopWidth: 3, borderTopColor: ev.color || thread.color }}
                          >
                            <div className="text-[11px] font-semibold text-ink leading-tight">{ev.title}</div>
                            {ev.description && (
                              <div className="text-[10px] text-ink-muted line-clamp-2 mt-1 leading-snug">{ev.description}</div>
                            )}
                          </div>
                        ))}

                        <button
                          onClick={() => {
                            addTimelineEvent({
                              threadId: thread.id,
                              chapterId: ch.id,
                              title: 'New plot beat',
                              description: 'Describe what shifts in this lane.',
                              color: thread.color,
                              characterIds: timelineFilterChar !== 'all' ? [timelineFilterChar] : [],
                              order: timelineEvents.length + 1,
                            });
                          }}
                          className="relative z-10 mt-auto flex items-center justify-center gap-1 py-1 rounded-lg text-[10px] text-ink-muted hover:text-accent hover:bg-surface/80 transition-colors"
                        >
                          <Plus className="w-3 h-3" /> Beat
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </Panel>

          {/* Edit Timeline Event Modal */}
          <Modal
            open={Boolean(editingEvent)}
            onClose={() => setEditingEvent(null)}
            title="Edit Timeline Card"
            subtitle="Link characters, shift swimlanes, or refine the dramatic turn."
          >
            {editingEvent && (
              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Card Title</label>
                  <input
                    value={editingEvent.title}
                    onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Description / Consequence</label>
                  <textarea
                    rows={3}
                    value={editingEvent.description}
                    onChange={(e) => setEditingEvent({ ...editingEvent, description: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs text-ink"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Swimlane</label>
                    <select
                      value={editingEvent.threadId}
                      onChange={(e) => setEditingEvent({ ...editingEvent, threadId: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
                    >
                      {book.plotThreads.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Chapter Slot</label>
                    <select
                      value={editingEvent.chapterId}
                      onChange={(e) => setEditingEvent({ ...editingEvent, chapterId: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
                    >
                      {book.chapters.map((c) => (
                        <option key={c.id} value={c.id}>Ch. {c.number}: {c.title}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1.5">Characters Involved</label>
                  <div className="flex flex-wrap gap-1.5">
                    {book.characters.map((c) => {
                      const active = editingEvent.characterIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          onClick={() =>
                            setEditingEvent({
                              ...editingEvent,
                              characterIds: active
                                ? editingEvent.characterIds.filter((id) => id !== c.id)
                                : [...editingEvent.characterIds, c.id],
                            })
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] border transition-colors ${
                            active ? 'bg-accent text-accent-ink border-accent' : 'bg-canvas border-line text-ink-secondary'
                          }`}
                        >
                          {c.name.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      deleteTimelineEvent(editingEvent.id);
                      setEditingEvent(null);
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </Button>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setEditingEvent(null)}>
                      <X className="w-3.5 h-3.5" /> Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        updateTimelineEvent(editingEvent.id, editingEvent);
                        setEditingEvent(null);
                      }}
                    >
                      Save Card
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </Modal>
        </div>
      )}

      {tab === 'beats' && (
        <div className="space-y-5">
          {/* Framework selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {FRAMEWORK_OPTIONS.map((fw) => {
              const active = book.activeFramework === fw.id;
              return (
                <button
                  key={fw.id}
                  onClick={() => {
                    if (active) return;
                    if (book.storyBeats.length && !window.confirm('Switching frameworks replaces this beat sheet with a new structural scaffold. Your current beat descriptions will be removed. Continue?')) return;
                    setStoryFramework(fw.id);
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    active ? 'bg-surface border-accent shadow-editorial' : 'bg-elevated border-line hover:border-line-strong'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">{fw.label}</span>
                    {active && <Badge variant="accent">Active</Badge>}
                  </div>
                  <p className="text-[11px] text-ink-muted mt-1">{fw.desc}</p>
                </button>
              );
            })}
          </div>

          <Panel className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <SectionEyebrow>Completion</SectionEyebrow>
                <div className="font-display text-2xl font-semibold text-ink">
                  {completedCount} of {book.storyBeats.length} beats locked
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={newBeatAct}
                  onChange={(e) => setNewBeatAct(e.target.value)}
                  className="w-20 px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
                  placeholder="Act"
                />
                <input
                  value={newBeatLabel}
                  onChange={(e) => setNewBeatLabel(e.target.value)}
                  className="w-48 px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
                  placeholder="Add custom beat…"
                />
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    if (!newBeatLabel.trim()) return;
                    addBeat(newBeatAct || 'Act II', newBeatLabel, 'Describe the dramatic reversal or turning point.', 50);
                    setNewBeatLabel('');
                  }}
                >
                  <Plus className="w-3.5 h-3.5" /> Add Beat
                </Button>
              </div>
            </div>

            <div className="space-y-2.5">
              {book.storyBeats.map((beat) => {
                const linkedCh = book.chapters.find((c) => c.id === beat.linkedChapterId);
                return (
                  <div
                    key={beat.id}
                    className={`flex flex-col md:flex-row md:items-center gap-3 p-4 rounded-xl border transition-colors ${
                      beat.completed ? 'bg-sage-soft/40 border-sage/30' : 'bg-canvas border-line'
                    }`}
                  >
                    <button
                      onClick={() => toggleBeatComplete(beat.id)}
                      className="text-ink-muted hover:text-sage shrink-0 self-start md:self-center"
                    >
                      {beat.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-sage" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div className="w-24 shrink-0">
                      <Badge variant="outline">{beat.act}</Badge>
                      <div className="text-[10px] text-ink-muted mt-1 font-mono">~{beat.targetPercent}% mark</div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <input
                        value={beat.label}
                        onChange={(e) => updateBeat(beat.id, { label: e.target.value })}
                        className="w-full font-semibold text-sm text-ink bg-transparent outline-none"
                      />
                      <textarea
                        rows={1}
                        value={beat.description}
                        onChange={(e) => updateBeat(beat.id, { description: e.target.value })}
                        className="w-full text-xs text-ink-secondary bg-transparent outline-none resize-none leading-relaxed"
                      />
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={beat.linkedChapterId || ''}
                        onChange={(e) => updateBeat(beat.id, { linkedChapterId: e.target.value || undefined })}
                        className="px-2.5 py-1.5 rounded-lg bg-surface border border-line text-[11px] text-ink"
                      >
                        <option value="">Link chapter…</option>
                        {book.chapters.map((c) => (
                          <option key={c.id} value={c.id}>Ch. {c.number}: {c.title}</option>
                        ))}
                      </select>
                      {linkedCh && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            selectChapter(linkedCh.id);
                            setActiveNav('manuscript');
                          }}
                        >
                          Open
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      )}

      {tab === 'matrix' && (
        <Panel className="p-5 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <SectionEyebrow>Plotter Grid</SectionEyebrow>
              <h3 className="font-display text-2xl font-semibold text-ink">Threads × Chapters Matrix</h3>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={newThreadColor}
                onChange={(e) => setNewThreadColor(e.target.value)}
                className="w-8 h-8 rounded cursor-pointer border border-line"
              />
              <input
                value={newThreadName}
                onChange={(e) => setNewThreadName(e.target.value)}
                placeholder="New subplot or mystery…"
                className="w-48 px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
              />
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  if (!newThreadName.trim()) return;
                  addPlotThread(newThreadName, 'subplot', newThreadColor);
                  setNewThreadName('');
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Add Thread
              </Button>
            </div>
          </div>

          <table className="w-full min-w-[820px] border-separate border-spacing-2">
            <thead>
              <tr>
                <th className="w-48 text-left text-[10px] font-semibold uppercase tracking-wider text-ink-muted p-2">Thread</th>
                {book.chapters.map((ch) => (
                  <th key={ch.id} className="text-left p-2 rounded-lg bg-subtle/70 border border-line">
                    <div className="text-[10px] font-mono text-ink-muted">CH {String(ch.number).padStart(2, '0')}</div>
                    <div className="text-xs font-semibold text-ink truncate max-w-[140px]">{ch.title}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {book.plotThreads.map((thread) => (
                <tr key={thread.id}>
                  <td className="align-top p-3 rounded-xl bg-surface border border-line">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: thread.color }} />
                      <span className="text-xs font-semibold text-ink">{thread.name}</span>
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-ink-muted mt-1">{thread.type}</div>
                  </td>
                  {book.chapters.map((ch) => (
                    <td key={ch.id} className="align-top p-0">
                      <textarea
                        rows={3}
                        value={thread.cells[ch.id] || ''}
                        onChange={(e) => updatePlotCell(thread.id, ch.id, e.target.value)}
                        placeholder="Add beat…"
                        className="w-full h-full min-h-[78px] p-2.5 rounded-xl bg-canvas border border-line focus:border-accent text-[11px] text-ink-secondary resize-none leading-snug"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {tab === 'pacing' && (
        <div className="space-y-6">
          <Panel className="p-6">
            <SectionEyebrow>Dramatic Arc</SectionEyebrow>
            <h3 className="font-display text-2xl font-semibold text-ink mb-4">Chapter-by-Chapter Tension Curve</h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={tensionData} margin={{ top: 12, right: 16, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="tensionGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 10]} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Area type="monotone" dataKey="tension" stroke="var(--accent)" strokeWidth={2.5} fill="url(#tensionGrad)" dot={{ r: 5, fill: 'var(--accent)' }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel className="p-6">
            <SectionEyebrow className="mb-3">Tune Chapter Tension</SectionEyebrow>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {book.chapters.map((ch) => (
                <div key={ch.id} className="p-3.5 rounded-xl bg-canvas border border-line">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-ink truncate">Ch. {ch.number}: {ch.title}</span>
                    <span className="font-mono text-accent font-semibold">{ch.tensionScore}/10</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={ch.tensionScore}
                    onChange={(e) => updateChapter(ch.id, { tensionScore: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                  <p className="text-[10.5px] text-ink-muted mt-1.5 line-clamp-1">{ch.synopsis || 'No synopsis yet.'}</p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
};
