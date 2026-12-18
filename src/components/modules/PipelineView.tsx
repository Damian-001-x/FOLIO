import React, { useState } from 'react';
import { Plus, Trash2, ChevronLeft, ChevronRight, Download, Calendar, Upload } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { PIPELINE_STAGES } from '../../data/seedData';
import { generateLinearExportPayload } from '../../lib/integrations/ecosystem';
import { ChapterStatus } from '../../types';
import { Badge, Button, Modal, SectionEyebrow } from '../ui/Primitives';
import { HoldToConfirmButton, ProgressBtnStatus, ProgressButton, VelocityTiltCard } from '../ui/TactileMotion';

const PRIORITY_BADGE: Record<string, 'danger' | 'brass' | 'default' | 'sage'> = {
  urgent: 'danger',
  high: 'brass',
  medium: 'default',
  low: 'sage',
};

export const PipelineView: React.FC = () => {
  const book = useActiveBook();
  const addPipelineTask = useAppStore((s) => s.addPipelineTask);
  const updatePipelineTask = useAppStore((s) => s.updatePipelineTask);
  const deletePipelineTask = useAppStore((s) => s.deletePipelineTask);
  const ecosystem = useAppStore((s) => s.ecosystem);
  const pushToast = useAppStore((s) => s.pushToast);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [stage, setStage] = useState<ChapterStatus>('drafting');
  const [priority, setPriority] = useState<'urgent' | 'high' | 'medium' | 'low'>('medium');
  const [dueDate, setDueDate] = useState('2027-01-15');
  const [assigneeId, setAssigneeId] = useState(book.team[0]?.id || '');
  const [syncStatus, setSyncStatus] = useState<ProgressBtnStatus>('idle');

  const activeStages = PIPELINE_STAGES.filter((st) =>
    ['concept', 'outline', 'drafting', 'dev_edit', 'revision', 'line_edit', 'proofread', 'typeset', 'ready', 'published'].includes(st.id)
  );

  const moveStage = (taskId: string, currentStage: ChapterStatus, dir: -1 | 1) => {
    const idx = activeStages.findIndex((s) => s.id === currentStage);
    const nextIdx = Math.max(0, Math.min(activeStages.length - 1, (idx === -1 ? 0 : idx) + dir));
    updatePipelineTask(taskId, { stage: activeStages[nextIdx].id });
  };

  const handleLinearExport = () => {
    setSyncStatus('working');
    const payload = generateLinearExportPayload(book, book.pipelineTasks, ecosystem.linearTeamKey);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `linear-sync-${ecosystem.linearTeamKey || 'OMN'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setTimeout(() => setSyncStatus('done'), 260);
    setTimeout(() => setSyncStatus('idle'), 2000);
    pushToast(`Exported ${payload.issues.length} tasks formatted for Linear team ${payload.teamKey}.`, 'success');
  };

  return (
    <div className="p-5 lg:p-6 flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5 shrink-0">
        <div>
          <SectionEyebrow>End-to-End Editorial Kanban</SectionEyebrow>
          <h2 className="font-display text-4xl font-semibold text-ink">Production Pipeline</h2>
          <p className="text-xs text-ink-muted mt-1">
            Track every chapter & asset from concept through print-ready release. Sync-ready for Linear team <span className="font-mono text-ink">{ecosystem.linearTeamKey || 'OMN'}</span>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => useStudioToolsStore.getState().openImportModal('tasks')}>
            <Upload className="w-3.5 h-3.5" /> Import Tasks
          </Button>
          <ProgressButton
            status={syncStatus}
            variant="outline"
            size="sm"
            onClick={handleLinearExport}
            idleLabel="Linear Sync Payload"
            workingLabel="Exporting…"
            doneLabel="Exported"
            icon={<Download className="w-3.5 h-3.5" />}
          />
          <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> New Task
          </Button>
        </div>
      </div>

      {/* Horizontal Kanban Board */}
      <div className="flex-1 overflow-x-auto pb-4">
        <div className="flex gap-3.5 h-full min-w-max">
          {activeStages.map((col) => {
            const tasks = book.pipelineTasks.filter((t) => t.stage === col.id);
            return (
              <div
                key={col.id}
                className="w-[260px] shrink-0 rounded-2xl bg-elevated border border-line flex flex-col max-h-full"
              >
                <div className="px-3.5 py-3 border-b border-line flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: col.color }} />
                    <span className="text-xs font-semibold text-ink">{col.label}</span>
                  </div>
                  <span className="text-[10px] font-mono text-ink-muted bg-subtle px-1.5 py-0.5 rounded-full">
                    {tasks.length}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
                  {tasks.length === 0 ? (
                    <div className="text-[11px] text-ink-muted/70 text-center py-6 border border-dashed border-line rounded-xl">
                      No tasks
                    </div>
                  ) : (
                    tasks.map((tk) => {
                      const assignee = book.team.find((m) => m.id === tk.assigneeId);
                      return (
                        <VelocityTiltCard key={tk.id} maxTilt={3.5}>
                        <div className="p-3 rounded-xl bg-surface border border-line shadow-sm space-y-2 group">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-ink leading-snug">{tk.title}</span>
                            <HoldToConfirmButton
                              size="icon"
                              variant="ghost"
                              icon={<Trash2 className="w-3 h-3" />}
                              label={`Hold to delete ${tk.title}`}
                              title="Press and hold to remove task"
                              onConfirm={() => deletePipelineTask(tk.id)}
                              className="opacity-65 group-hover:opacity-100"
                            />
                          </div>
                          {tk.description && <p className="text-[11px] text-ink-muted line-clamp-2 leading-snug">{tk.description}</p>}

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={PRIORITY_BADGE[tk.priority] || 'default'} className="capitalize">{tk.priority}</Badge>
                            {tk.linearIssueKey && <Badge variant="outline" className="font-mono">{tk.linearIssueKey}</Badge>}
                          </div>

                          <div className="flex items-center justify-between pt-1.5 border-t border-line">
                            <div className="flex items-center gap-1.5 text-[10px] text-ink-muted">
                              {assignee && (
                                <span
                                  className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center"
                                  style={{ backgroundColor: assignee.color }}
                                  title={assignee.name}
                                >
                                  {assignee.initials}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3" /> {tk.dueDate.slice(5)}
                              </span>
                            </div>
                            <div className="flex items-center gap-0.5">
                              <button onClick={() => moveStage(tk.id, tk.stage, -1)} className="p-1 rounded hover:bg-subtle text-ink-muted hover:text-ink" title="Move back">
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => moveStage(tk.id, tk.stage, 1)} className="p-1 rounded hover:bg-subtle text-ink-muted hover:text-ink" title="Advance stage">
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                        </VelocityTiltCard>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Production Task">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            addPipelineTask({ title, description: desc, stage, priority, assigneeId, dueDate, tags: ['editorial'] });
            setTitle('');
            setDesc('');
            setModalOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Task Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink" />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Details</label>
            <textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs text-ink" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Stage</label>
              <select value={stage} onChange={(e) => setStage(e.target.value as ChapterStatus)} className="w-full px-2.5 py-2 rounded-lg bg-canvas border border-line text-xs text-ink">
                {activeStages.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as any)} className="w-full px-2.5 py-2 rounded-lg bg-canvas border border-line text-xs text-ink">
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Assignee</label>
              <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-canvas border border-line text-xs text-ink">
                {book.team.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.roleLabel})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Due Date</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-canvas border border-line text-xs text-ink" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Add Task</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
