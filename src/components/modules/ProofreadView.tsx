import React, { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Wand2, CheckCircle2, AlertTriangle, AlertCircle, RotateCcw, ArrowRight, ExternalLink } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { analyzeReadability, normalizeTypography, runProofreadAudit } from '../../lib/nlp/proofreadEngine';
import { replaceTextInChapter, transformTextInChapter } from '../../lib/scenes';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';

export const ProofreadView: React.FC = () => {
  const book = useActiveBook();
  const activeChapterId = useAppStore((s) => s.activeChapterId);
  const selectChapter = useAppStore((s) => s.selectChapter);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const updateChapter = useAppStore((s) => s.updateChapter);
  const createSnapshot = useAppStore((s) => s.createSnapshot);
  const ignoredIds = useAppStore((s) => s.ignoredProofIssueIds);
  const ignoreProofIssue = useAppStore((s) => s.ignoreProofIssue);
  const clearIgnoredProofIssues = useAppStore((s) => s.clearIgnoredProofIssues);
  const addPipelineTask = useAppStore((s) => s.addPipelineTask);
  const pushToast = useAppStore((s) => s.pushToast);

  const [scope, setScope] = useState<'all' | 'chapter'>('all');
  const [houseStyle, setHouseStyle] = useState<'US' | 'UK'>('US');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning' | 'style'>('all');

  const targetChapters = useMemo(() => {
    if (scope === 'chapter') {
      const found = book.chapters.find((c) => c.id === activeChapterId) || book.chapters[0];
      return found ? [found] : [];
    }
    return book.chapters;
  }, [scope, book.chapters, activeChapterId]);

  const combinedText = useMemo(() => targetChapters.map((c) => c.content).join('\n\n'), [targetChapters]);
  const stats = useMemo(() => analyzeReadability(combinedText), [combinedText]);
  const allIssues = useMemo(
    () => runProofreadAudit(targetChapters, book.codex, houseStyle, ignoredIds),
    [targetChapters, book.codex, houseStyle, ignoredIds]
  );

  const filteredIssues = severityFilter === 'all' ? allIssues : allIssues.filter((i) => i.severity === severityFilter);

  const handleBulkNormalize = () => {
    targetChapters.forEach((ch) => {
      createSnapshot(ch.id, `Auto-backup before ${houseStyle} Typography Polish`);
      updateChapter(ch.id, transformTextInChapter(ch, (txt) => normalizeTypography(txt, houseStyle)));
    });
    pushToast(`Normalized typography & ${houseStyle} spelling across ${targetChapters.length} chapter(s) (auto-snapshot saved).`, 'success');
  };

  const handleApplyFix = (chapterId: string, matchText: string, replacement?: string) => {
    if (!replacement) return;
    const ch = book.chapters.find((c) => c.id === chapterId);
    if (!ch) return;
    updateChapter(chapterId, replaceTextInChapter(ch, matchText, replacement));
    pushToast(`Fixed "${matchText}" → "${replacement}"`, 'success');
  };

  return (
    <div className="p-5 lg:p-8 max-w-[1440px] mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionEyebrow>Deterministic NLP Quality Engine</SectionEyebrow>
          <h2 className="font-display text-4xl font-semibold text-ink">Proofread & Style Lab</h2>
          <p className="text-xs text-ink-muted mt-1">
            Zero-latency client-side audits for passive voice, adverbs, echo words, US/UK drift, readability grades, and typography.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex p-1 bg-subtle rounded-xl border border-line text-xs">
            <button onClick={() => setScope('all')} className={`px-3 py-1 rounded-lg ${scope === 'all' ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-ink-muted'}`}>Whole Book</button>
            <button onClick={() => setScope('chapter')} className={`px-3 py-1 rounded-lg ${scope === 'chapter' ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-ink-muted'}`}>Active Chapter</button>
          </div>
          <div className="flex p-1 bg-subtle rounded-xl border border-line text-xs">
            <button onClick={() => setHouseStyle('US')} className={`px-2.5 py-1 rounded-lg ${houseStyle === 'US' ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-ink-muted'}`}>US</button>
            <button onClick={() => setHouseStyle('UK')} className={`px-2.5 py-1 rounded-lg ${houseStyle === 'UK' ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-ink-muted'}`}>UK</button>
          </div>
          <Button variant="primary" size="sm" onClick={handleBulkNormalize}>
            <Wand2 className="w-3.5 h-3.5" /> Auto-Polish Typography
          </Button>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          { label: 'Reading Ease', value: stats.fleschReadingEase, sub: 'Flesch (60–80 ideal)' },
          { label: 'Grade Level', value: stats.fleschKincaidGrade, sub: `SMOG ${stats.smogGrade} · Fog ${stats.gunningFog}` },
          { label: 'Dialogue Share', value: `${stats.dialogueRatioPercent}%`, sub: 'Quoted speech ratio' },
          { label: 'Adverb Density', value: `${stats.adverbPercent}%`, sub: '< 1.5% crisp target' },
          { label: 'Passive Voice', value: stats.passiveCount, sub: 'Across selected scope' },
          { label: 'Unique Vocab', value: `${stats.uniqueWordRatio}%`, sub: `${stats.avgSentenceLength} w / sentence` },
        ].map((kpi) => (
          <Panel key={kpi.label} className="p-4">
            <SectionEyebrow>{kpi.label}</SectionEyebrow>
            <div className="font-display text-3xl font-semibold text-ink mt-1 tabular-nums">{kpi.value}</div>
            <div className="text-[10px] text-ink-muted mt-1">{kpi.sub}</div>
          </Panel>
        ))}
      </div>

      {/* Charts & Top Words */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Panel className="xl:col-span-7 p-5">
          <SectionEyebrow>Cadence Rhythm</SectionEyebrow>
          <h3 className="font-display text-2xl font-semibold text-ink mb-3">Sentence Length Distribution (Words)</h3>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.sentenceLengthBuckets} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="count" fill="var(--accent)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="xl:col-span-5 p-5">
          <SectionEyebrow>Lexicon Fingerprint</SectionEyebrow>
          <h3 className="font-display text-2xl font-semibold text-ink mb-3">Most Frequent Content Words</h3>
          <div className="flex flex-wrap gap-2">
            {stats.topWords.map((w) => (
              <div key={w.word} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-subtle border border-line text-xs">
                <span className="font-medium text-ink">{w.word}</span>
                <span className="text-[10px] font-mono text-accent">{w.count}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-3 border-t border-line text-[11px] text-ink-muted">
            {book.codex.filter((c) => c.spellcheckSafe).length} custom World Codex terms excluded from echo/spelling alerts.
          </div>
        </Panel>
      </div>

      {/* Issues Ledger */}
      <Panel className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-2xl font-semibold text-ink mr-2">Issues Ledger ({filteredIssues.length})</h3>
            {(['all', 'error', 'warning', 'style'] as const).map((sev) => (
              <button
                key={sev}
                onClick={() => setSeverityFilter(sev)}
                className={`px-2.5 py-1 rounded-full text-xs capitalize ${
                  severityFilter === sev ? 'bg-accent text-accent-ink font-medium' : 'bg-subtle text-ink-muted hover:text-ink'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
          {ignoredIds.length > 0 && (
            <Button variant="ghost" size="sm" onClick={clearIgnoredProofIssues}>
              <RotateCcw className="w-3.5 h-3.5" /> Restore {ignoredIds.length} Ignored
            </Button>
          )}
        </div>

        <div className="divide-y divide-line">
          {filteredIssues.length === 0 ? (
            <div className="py-10 text-center text-sm text-sage flex flex-col items-center gap-2">
              <CheckCircle2 className="w-7 h-7" /> Zero issues match this filter — manuscript is sparkling clean.
            </div>
          ) : (
            filteredIssues.slice(0, 60).map((iss) => (
              <div key={iss.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {iss.severity === 'error' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-danger shrink-0" />
                    ) : iss.severity === 'warning' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-brass shrink-0" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-ink-muted/60 shrink-0" />
                    )}
                    <Badge variant={iss.severity === 'error' ? 'danger' : iss.severity === 'warning' ? 'brass' : 'default'}>
                      {iss.type.replace('_', ' ')}
                    </Badge>
                    <span className="text-[11px] font-medium text-ink-secondary">{iss.chapterTitle}</span>
                    <span className="text-xs font-mono text-accent font-semibold">“{iss.matchText}”</span>
                  </div>
                  <div className="text-xs text-ink-secondary">{iss.message}</div>
                  <div className="text-[11px] font-serif italic text-ink-muted truncate">{iss.context}</div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {iss.replacement && (
                    <Button size="sm" variant="primary" onClick={() => handleApplyFix(iss.chapterId, iss.matchText, iss.replacement)}>
                      Fix → “{iss.replacement}”
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      selectChapter(iss.chapterId);
                      setActiveNav('manuscript');
                    }}
                    title="Jump to chapter in Manuscript editor"
                  >
                    <ExternalLink className="w-3 h-3" /> Open
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      addPipelineTask({
                        title: `Proofread: ${iss.type.replace('_', ' ')} in ${iss.chapterTitle}`,
                        description: `${iss.message}\n\nContext: ${iss.context}`,
                        stage: 'proofread',
                        priority: iss.severity === 'error' ? 'high' : 'low',
                        assigneeId: book.team.find((t) => t.role === 'proofreader')?.id || book.team[0]?.id || '',
                        chapterId: iss.chapterId,
                        dueDate: '2027-01-12',
                        tags: ['proofread'],
                      });
                    }}
                  >
                    Task <ArrowRight className="w-3 h-3" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => ignoreProofIssue(iss.id)}>Ignore</Button>
                </div>
              </div>
            ))
          )}
        </div>
      </Panel>
    </div>
  );
};
