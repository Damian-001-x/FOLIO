import React, { useState } from 'react';
import { Check, X, MessageSquare, ShieldCheck, ArrowUpRight } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { TeamRole } from '../../types';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';

export const TeamReviewView: React.FC = () => {
  const book = useActiveBook();
  const activeRole = useAppStore((s) => s.activeRole);
  const setActiveRole = useAppStore((s) => s.setActiveRole);
  const toggleCommentStatus = useAppStore((s) => s.toggleCommentStatus);
  const replyToComment = useAppStore((s) => s.replyToComment);
  const resolveSuggestion = useAppStore((s) => s.resolveSuggestion);
  const selectChapter = useAppStore((s) => s.selectChapter);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const pushToast = useAppStore((s) => s.pushToast);

  const [tab, setTab] = useState<'queue' | 'roster'>('queue');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const filteredComments = book.comments.filter((c) => (statusFilter === 'all' ? true : c.status === statusFilter));
  const pendingSug = book.suggestions.filter((s) => s.status === 'pending');

  return (
    <div className="p-5 lg:p-8 max-w-[1440px] mx-auto space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionEyebrow>Multi-Role Editorial Room</SectionEyebrow>
          <h2 className="font-display text-4xl font-semibold text-ink">Publishing Team & Review Queue</h2>
          <p className="text-xs text-ink-muted mt-1">
            Collaborate across Author, Developmental Editor, Line Editor, Proofreader, Art Director, Typesetter & Publisher roles.
          </p>
        </div>
        <div className="flex p-1 bg-subtle rounded-xl border border-line text-xs">
          <button onClick={() => setTab('queue')} className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 ${tab === 'queue' ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-ink-muted'}`}>
            <MessageSquare className="w-3.5 h-3.5" /> Review Queue ({pendingSug.length + book.comments.filter((c) => c.status === 'open').length})
          </button>
          <button onClick={() => setTab('roster')} className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 ${tab === 'roster' ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-ink-muted'}`}>
            <ShieldCheck className="w-3.5 h-3.5" /> Team & RBAC ({book.team.length})
          </button>
        </div>
      </div>

      {tab === 'queue' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Tracked Changes Queue */}
          <Panel className="xl:col-span-5 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <SectionEyebrow>Pending Approvals</SectionEyebrow>
                <h3 className="font-display text-2xl font-semibold text-ink">Tracked Changes ({book.suggestions.length})</h3>
              </div>
            </div>
            <div className="space-y-3">
              {book.suggestions.map((sg) => {
                const author = book.team.find((t) => t.id === sg.authorId);
                const ch = book.chapters.find((c) => c.id === sg.chapterId);
                return (
                  <div key={sg.id} className="p-4 rounded-xl bg-canvas border border-line space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-full text-[9px] font-bold text-white flex items-center justify-center shrink-0" style={{ backgroundColor: author?.color || '#9a342d' }}>
                          {author?.initials}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-ink truncate">{author?.name}</div>
                          <div className="text-[10px] text-ink-muted">Ch. {ch?.number}: {ch?.title}</div>
                        </div>
                      </div>
                      <Badge variant={sg.status === 'accepted' ? 'sage' : sg.status === 'rejected' ? 'default' : 'brass'}>
                        {sg.status}
                      </Badge>
                    </div>
                    <div className="p-2.5 rounded-lg bg-surface border border-line text-xs space-y-1 font-serif">
                      <div className="line-through text-danger/85">{sg.originalText}</div>
                      <div className="text-sage font-medium">{sg.suggestedText}</div>
                    </div>
                    <p className="text-[11px] text-ink-muted">{sg.rationale}</p>
                    {sg.status === 'pending' && (
                      <div className="flex gap-2 pt-1">
                        <Button size="sm" variant="primary" className="flex-1" onClick={() => resolveSuggestion(sg.id, 'accepted')}>
                          <Check className="w-3.5 h-3.5" /> Accept & Apply
                        </Button>
                        <Button size="sm" variant="ghost" className="flex-1" onClick={() => resolveSuggestion(sg.id, 'rejected')}>
                          <X className="w-3.5 h-3.5" /> Reject
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* Margin Comments Threads */}
          <Panel className="xl:col-span-7 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <SectionEyebrow>Threaded Margin Notes</SectionEyebrow>
                <h3 className="font-display text-2xl font-semibold text-ink">Editorial Comments ({filteredComments.length})</h3>
              </div>
              <div className="flex gap-1">
                {(['all', 'open', 'resolved'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-full text-xs capitalize ${statusFilter === st ? 'bg-accent text-accent-ink font-medium' : 'bg-subtle text-ink-muted'}`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredComments.map((cm) => {
                const author = book.team.find((t) => t.id === cm.authorId);
                const ch = book.chapters.find((c) => c.id === cm.chapterId);
                return (
                  <div key={cm.id} className="p-4 rounded-xl bg-canvas border border-line space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full text-[9px] font-bold text-white flex items-center justify-center" style={{ backgroundColor: author?.color || '#9a342d' }}>
                          {author?.initials}
                        </span>
                        <div>
                          <span className="text-xs font-semibold text-ink">{author?.name}</span>
                          <span className="text-[11px] text-ink-muted ml-2">{author?.roleLabel}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={cm.status === 'resolved' ? 'sage' : 'accent'}>{cm.category}</Badge>
                        {ch && (
                          <button
                            onClick={() => {
                              selectChapter(ch.id);
                              setActiveNav('manuscript');
                            }}
                            className="text-[11px] text-ink-muted hover:text-accent flex items-center gap-0.5"
                          >
                            Ch. {ch.number} <ArrowUpRight className="w-3 h-3" />
                          </button>
                        )}
                        <Button size="sm" variant="outline" onClick={() => toggleCommentStatus(cm.id)}>
                          {cm.status === 'open' ? 'Resolve' : 'Reopen'}
                        </Button>
                      </div>
                    </div>

                    {cm.excerpt && (
                      <div className="text-xs font-serif italic text-ink-muted border-l-2 border-accent pl-3 py-0.5">
                        “{cm.excerpt}”
                      </div>
                    )}
                    <p className="text-xs text-ink-secondary leading-relaxed">{cm.body}</p>

                    {cm.replies.length > 0 && (
                      <div className="pl-4 border-l border-line space-y-2 pt-1">
                        {cm.replies.map((rp) => {
                          const ra = book.team.find((t) => t.id === rp.authorId);
                          return (
                            <div key={rp.id} className="text-[11px] bg-surface p-2 rounded-lg border border-line">
                              <span className="font-semibold text-ink">{ra?.name}: </span>
                              <span className="text-ink-secondary">{rp.body}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex gap-2 pt-1">
                      <input
                        value={replyDrafts[cm.id] || ''}
                        onChange={(e) => setReplyDrafts({ ...replyDrafts, [cm.id]: e.target.value })}
                        placeholder="Add reply to thread…"
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const txt = replyDrafts[cm.id]?.trim();
                          if (!txt) return;
                          replyToComment(cm.id, txt);
                          setReplyDrafts({ ...replyDrafts, [cm.id]: '' });
                        }}
                      >
                        Reply
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {book.team.map((tm) => {
            const isActive = tm.role === activeRole;
            return (
              <Panel key={tm.id} className={`p-5 flex flex-col justify-between gap-4 ${isActive ? 'border-accent' : ''}`}>
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold text-white shadow-sm" style={{ backgroundColor: tm.color }}>
                        {tm.initials}
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-ink">{tm.name}</div>
                        <div className="text-xs text-accent font-medium">{tm.roleLabel}</div>
                        <div className="text-[10.5px] text-ink-muted">{tm.email}</div>
                      </div>
                    </div>
                    <Badge variant={tm.status === 'online' ? 'sage' : tm.status === 'reviewing' ? 'brass' : 'default'}>
                      {tm.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-secondary leading-relaxed mt-3">{tm.bio}</p>
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {tm.permissions.map((perm) => (
                      <span key={perm} className="text-[10px] font-mono px-2 py-0.5 rounded bg-subtle text-ink-muted">
                        {perm}
                      </span>
                    ))}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant={isActive ? 'outline' : 'primary'}
                  disabled={isActive}
                  onClick={() => {
                    setActiveRole(tm.role as TeamRole);
                    pushToast(`Now acting as ${tm.name} (${tm.roleLabel})`, 'info');
                  }}
                >
                  {isActive ? 'Active Persona' : `Switch to ${tm.roleLabel}`}
                </Button>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
};
