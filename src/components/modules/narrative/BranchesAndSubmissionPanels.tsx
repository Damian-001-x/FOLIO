import React, { useEffect, useMemo, useState } from 'react';
import {
  GitBranch,
  Plus,
  Trash2,
  GitMerge,
  Sparkles,
  RefreshCw,
  FileDown,
  Copy,
  Check,
  ShieldCheck,
} from 'lucide-react';
import { BookProject } from '../../../types';
import { useAppStore } from '../../../store/useAppStore';
import { replaceTextInChapter } from '../../../lib/scenes';
import {
  chapterContent,
  computeBranchDiff,
  createBranchFromBook,
  loadBranches,
  ManuscriptBranch,
  saveBranches,
} from '../../../lib/narrative/branchEngine';
import { buildSubmissionKit, exportWatermarkedArcPdf } from '../../../lib/narrative/submissionEngine';
import { Badge, Button, Panel, SectionEyebrow } from '../../ui/Primitives';
import {
  GlidingTabBar,
  HoldToConfirmButton,
  MagneticButton,
  ProgressBtnStatus,
  ProgressButton,
  ProseSkeleton,
  SkeletonHandoff,
} from '../../ui/TactileMotion';

export const BranchesPanel: React.FC<{ book: BookProject }> = ({ book }) => {
  const updateChapter = useAppStore((s) => s.updateChapter);
  const pushToast = useAppStore((s) => s.pushToast);

  const [branches, setBranches] = useState<ManuscriptBranch[]>(() => loadBranches(book.id));
  const [activeBranchId, setActiveBranchId] = useState<string>('');
  const [activeChapterId, setActiveChapterId] = useState<string>(book.chapters[0]?.id || '');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [showDiff, setShowDiff] = useState(true);

  useEffect(() => {
    const loaded = loadBranches(book.id);
    setBranches(loaded);
    setActiveBranchId(loaded[0]?.id || '');
  }, [book.id]);

  const persist = (next: ManuscriptBranch[]) => {
    setBranches(next);
    saveBranches(book.id, next);
  };

  const handleCreate = () => {
    const label = newName.trim() || `What-If Draft ${branches.length + 1}`;
    const created = createBranchFromBook(book, label, newDesc, branches.length);
    const next = [created, ...branches];
    persist(next);
    setActiveBranchId(created.id);
    setNewName('');
    setNewDesc('');
    pushToast(`Created alternate branch "${created.name}".`, 'success');
  };

  const activeBranch = branches.find((b) => b.id === activeBranchId) || null;
  const mainCh = book.chapters.find((c) => c.id === activeChapterId) || book.chapters[0];
  const brCh = activeBranch?.chapters.find((c) => c.chapterId === mainCh?.id) || null;

  const diff = useMemo(
    () => (mainCh && brCh ? computeBranchDiff(mainCh, brCh) : null),
    [mainCh, brCh],
  );

  const updateBranchText = (text: string) => {
    if (!activeBranch || !mainCh) return;
    const next = branches.map((b) =>
      b.id === activeBranch.id
        ? {
            ...b,
            updatedAt: new Date().toISOString(),
            chapters: b.chapters.map((c) => (c.chapterId === mainCh.id ? { ...c, content: text } : c)),
          }
        : b,
    );
    persist(next);
  };

  const mergeChapterToMain = () => {
    if (!activeBranch || !mainCh || !brCh) return;
    const original = chapterContent(mainCh);
    const patch = replaceTextInChapter(mainCh, original, brCh.content);
    updateChapter(mainCh.id, {
      ...patch,
      content: brCh.content,
      scenes: mainCh.scenes && mainCh.scenes.length === 1
        ? [{ ...mainCh.scenes[0], content: brCh.content, updatedAt: new Date().toISOString() }]
        : mainCh.scenes,
      snapshots: [
        {
          id: `snap-br-${Date.now()}`,
          timestamp: new Date().toISOString(),
          label: `Before merge from ${activeBranch.name}`,
          authorId: book.team[0]?.id || 'author',
          wordCount: original.trim() ? original.trim().split(/\s+/).length : 0,
          content: original,
        },
        ...mainCh.snapshots,
      ].slice(0, 12),
    });
    pushToast(`Merged Ch. ${mainCh.number} from "${activeBranch.name}" into Main Draft (snapshot saved).`, 'success');
  };

  const deleteBranch = (id: string) => {
    const next = branches.filter((b) => b.id !== id);
    persist(next);
    if (activeBranchId === id) setActiveBranchId(next[0]?.id || '');
    pushToast('Branch deleted.', 'info');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionEyebrow>What-If Branching · Manuscript Multiverse</SectionEyebrow>
          <p className="text-xs text-ink-secondary mt-0.5">
            Fork named alternate drafts (<em>“Darker Ending”</em>, <em>“First-Person POV”</em>), test risky edits safely, inspect semantic word & tension diffs, and merge back with an automatic safety snapshot.
          </p>
        </div>
        <Badge variant="sage">{branches.length} alternate branch{branches.length === 1 ? '' : 'es'}</Badge>
      </div>

      <Panel className="p-3.5 flex flex-wrap items-center gap-2">
        <GitBranch className="w-4 h-4 text-accent shrink-0" />
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Branch name (e.g., Darker Ending, Cut Ch. 3)…"
          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-subtle border border-line text-xs text-ink outline-none focus:border-accent/50"
        />
        <input
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
          placeholder="Hypothesis or editorial note…"
          className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-subtle border border-line text-xs text-ink outline-none focus:border-accent/50"
        />
        <Button size="sm" variant="primary" onClick={handleCreate}>
          <Plus className="w-3.5 h-3.5" /> Fork Current Draft
        </Button>
      </Panel>

      {branches.length === 0 ? (
        <Panel className="p-10 text-center space-y-2">
          <GitBranch className="w-8 h-8 text-ink-muted mx-auto" />
          <div className="font-display text-lg font-semibold text-ink">No Alternate Branches Yet</div>
          <p className="text-xs text-ink-secondary max-w-md mx-auto">
            Fork your Main Draft above to experiment freely with new openings, POV swaps, or darker endings without risking a single word of your live manuscript.
          </p>
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
          {/* Branch List */}
          <div className="space-y-2">
            <div className="p-3 rounded-xl bg-subtle/60 border border-line text-xs">
              <div className="font-semibold text-ink">● Main Draft (HEAD)</div>
              <div className="text-[10.5px] text-ink-muted mt-0.5">{book.chapters.length} live chapters</div>
            </div>
            {branches.map((b) => (
              <div
                key={b.id}
                onClick={() => setActiveBranchId(b.id)}
                className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                  activeBranch?.id === b.id ? 'bg-accent-soft/45 border-accent/40' : 'bg-surface border-line hover:bg-subtle'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
                      <span className="text-xs font-semibold text-ink truncate">{b.name}</span>
                    </div>
                    <p className="text-[10.5px] text-ink-muted line-clamp-2 mt-0.5">{b.description}</p>
                  </div>
                  <HoldToConfirmButton
                    size="icon"
                    variant="ghost"
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    label={`Hold to delete branch ${b.name}`}
                    title="Press and hold to delete branch"
                    onConfirm={() => deleteBranch(b.id)}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Branch Editor & Semantic Diff */}
          {activeBranch && mainCh && brCh && diff && (
            <Panel className="p-4 space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={mainCh.id}
                    onChange={(e) => setActiveChapterId(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-subtle border border-line text-xs text-ink"
                  >
                    {book.chapters.map((c) => <option key={c.id} value={c.id}>Ch. {c.number}: {c.title}</option>)}
                  </select>
                  <Badge variant={diff.deltaWords === 0 ? 'default' : diff.deltaWords > 0 ? 'sage' : 'brass'}>
                    Δ Words: {diff.deltaWords >= 0 ? `+${diff.deltaWords}` : diff.deltaWords}
                  </Badge>
                  <Badge variant={diff.deltaTension >= 0 ? 'accent' : 'default'}>
                    Δ Tension: {diff.deltaTension >= 0 ? `+${diff.deltaTension}` : diff.deltaTension}
                  </Badge>
                  <Badge>Dialogue: {diff.mainDialoguePct}% → {diff.branchDialoguePct}%</Badge>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => setShowDiff((v) => !v)}>
                    {showDiff ? 'Hide Diff' : 'Show Diff'}
                  </Button>
                  <Button size="sm" variant="primary" onClick={mergeChapterToMain} disabled={!diff.changed}>
                    <GitMerge className="w-3.5 h-3.5" /> Merge to Main
                  </Button>
                </div>
              </div>

              <textarea
                value={brCh.content}
                onChange={(e) => updateBranchText(e.target.value)}
                rows={9}
                className="w-full p-3.5 rounded-xl bg-canvas border border-line font-serif text-sm text-ink leading-relaxed outline-none focus:border-accent/50 resize-y"
                placeholder="Edit this chapter freely on the alternate branch…"
              />

              {showDiff && (
                <div className="space-y-1.5">
                  <SectionEyebrow>Semantic Diff vs Main Draft</SectionEyebrow>
                  {!diff.changed ? (
                    <div className="text-xs text-ink-muted italic">No divergence on Ch. {mainCh.number} yet. Edit the branch text above to preview live diff & pacing impact.</div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto rounded-xl border border-line bg-canvas p-2.5 space-y-0.5 font-mono text-[11px]">
                      {diff.lines.map((ln, idx) => (
                        <div
                          key={idx}
                          className={
                            ln.kind === 'added'
                              ? 'bg-sage-soft/65 text-sage px-2 py-0.5 rounded'
                              : ln.kind === 'removed'
                              ? 'bg-accent-soft/65 text-accent line-through px-2 py-0.5 rounded'
                              : 'text-ink-muted px-2 py-0.5 truncate'
                          }
                        >
                          {ln.kind === 'added' ? '+ ' : ln.kind === 'removed' ? '- ' : '  '}
                          {ln.text || ' '}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Panel>
          )}
        </div>
      )}
    </div>
  );
};

export const SubmissionAndArcPanel: React.FC<{ book: BookProject }> = ({ book }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const baseKit = useMemo(() => buildSubmissionKit(book), [book]);

  const [kitDoc, setKitDoc] = useState<'query' | 'synopsis' | 'blurb'>('query');
  const [aiPolished, setAiPolished] = useState<string>('');
  const [polishing, setPolishing] = useState(false);
  const [copied, setCopied] = useState(false);

  const [recipientName, setRecipientName] = useState('Maya Chen — Literary Agent');
  const [recipientEmail, setRecipientEmail] = useState('submissions@harborlit.example');
  const [chapterLimit, setChapterLimit] = useState(0);
  const [arcStatus, setArcStatus] = useState<ProgressBtnStatus>('idle');
  const [arcPct, setArcPct] = useState(0);

  const activeText = aiPolished || (kitDoc === 'query' ? baseKit.queryLetter : kitDoc === 'synopsis' ? baseKit.synopsisOnePage : baseKit.jacketBlurb);

  const handlePolishAI = async () => {
    setPolishing(true);
    try {
      const r = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          model: 'gemini-3.5-flash-lite',
          autoRotate: true,
          systemPrompt: 'You are a top literary agent and book jacket copywriter. Elevate the provided publishing submission text so it is magnetic, commercial, and crisp. Keep facts faithful.',
          prompt: `Document type: ${kitDoc === 'query' ? '250-word literary query letter' : kitDoc === 'synopsis' ? 'One-page crisp synopsis' : 'Back-cover jacket blurb'}\n\nDRAFT:\n${activeText}`,
        }),
      });
      if (r.ok) {
        const d = await r.json();
        setAiPolished(String(d.text || '').trim());
        pushToast(`Polished ${kitDoc} via ${d.model || 'Gemini'}.`, 'success');
      } else {
        pushToast('AI polish unavailable right now.', 'warning');
      }
    } catch {
      pushToast('Could not reach AI proxy.', 'warning');
    } finally {
      setPolishing(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
      pushToast('Copied to clipboard.', 'success');
    } catch {
      pushToast('Copy blocked by browser permissions.', 'warning');
    }
  };

  const handleExportArc = () => {
    setArcStatus('working');
    setArcPct(35);
    try {
      const filename = exportWatermarkedArcPdf(book, recipientName.trim(), recipientEmail.trim(), chapterLimit);
      setArcPct(100);
      setTimeout(() => setArcStatus('done'), 260);
      setTimeout(() => {
        setArcStatus('idle');
        setArcPct(0);
      }, 2100);
      pushToast(`Exported watermarked ARC: ${filename}`, 'success');
    } catch {
      setArcStatus('idle');
      setArcPct(0);
      pushToast('ARC PDF export failed.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionEyebrow>Live Submission Kit & Watermarked ARC Generator</SectionEyebrow>
          <p className="text-xs text-ink-secondary mt-0.5">
            Stay agent-ready as your chapters evolve — instant query letters, synopsis, BISAC codes, and personalized watermarked Advance Reader Copy PDFs.
          </p>
        </div>
        <Badge variant="sage">{baseKit.wordCount.toLocaleString()} live words</Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        {/* Submission Copy */}
        <Panel className="p-4 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <GlidingTabBar
              layoutId="submission-doc-pill"
              value={kitDoc}
              onChange={(next) => { setKitDoc(next); setAiPolished(''); }}
              tabs={[
                { id: 'query', label: 'Query Letter' },
                { id: 'synopsis', label: '1-Page Synopsis' },
                { id: 'blurb', label: 'Jacket Blurb' },
              ]}
              className="flex p-0.5 rounded-xl bg-subtle border border-line text-xs"
              buttonClassName="px-3 py-1 rounded-lg font-medium"
              pillClassName="bg-surface shadow-sm rounded-lg"
              activeTextClassName="text-ink"
              inactiveTextClassName="text-ink-secondary hover:text-ink"
            />
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="ghost" onClick={handleCopy}>
                {copied ? <Check className="w-3.5 h-3.5 text-sage" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
              <MagneticButton maxOffset={3.5}>
                <Button size="sm" variant="primary" onClick={handlePolishAI} disabled={polishing}>
                  {polishing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Polish w/ AI
                </Button>
              </MagneticButton>
            </div>
          </div>

          <SkeletonHandoff
            loading={polishing}
            idKey={`kit-${kitDoc}-${aiPolished.length}`}
            skeleton={<ProseSkeleton lines={7} />}
          >
            <pre className="whitespace-pre-wrap font-serif text-[13.5px] leading-relaxed text-ink bg-canvas border border-line rounded-xl p-4 max-h-80 overflow-y-auto">
              {activeText}
            </pre>
          </SkeletonHandoff>

          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div>
              <SectionEyebrow>BISAC Categories</SectionEyebrow>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {baseKit.bisacSuggestions.map((b) => <Badge key={b}>{b}</Badge>)}
              </div>
            </div>
            <div>
              <SectionEyebrow>Comp Titles</SectionEyebrow>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {baseKit.compSuggestions.map((c) => <Badge key={c} variant="brass">{c}</Badge>)}
              </div>
            </div>
          </div>
        </Panel>

        {/* Watermarked ARC PDF Generator */}
        <Panel className="p-4 space-y-3 h-fit">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-accent" />
            <SectionEyebrow>Watermarked ARC Exporter</SectionEyebrow>
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Generates a print-styled PDF Advance Reader Copy stamped with a diagonal proof watermark, unique tracking ID, and per-recipient footer.
          </p>
          <div className="space-y-2.5 text-xs">
            <label className="block space-y-1">
              <span className="text-ink-muted font-medium">Recipient Name</span>
              <input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-subtle border border-line text-ink outline-none focus:border-accent/50"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-ink-muted font-medium">Recipient Email</span>
              <input
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-subtle border border-line text-ink outline-none focus:border-accent/50"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-ink-muted font-medium">Chapters Included</span>
              <select
                value={chapterLimit}
                onChange={(e) => setChapterLimit(Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-lg bg-subtle border border-line text-ink"
              >
                <option value={0}>Full Manuscript ({book.chapters.length} chapters)</option>
                <option value={1}>First Chapter Sample</option>
                <option value={3}>Opening 3 Chapters (Agent Partial)</option>
              </select>
            </label>
          </div>
          <MagneticButton maxOffset={3.5} className="w-full">
            <ProgressButton
              status={arcStatus}
              progress={arcPct}
              onClick={handleExportArc}
              idleLabel="Download Watermarked ARC PDF"
              workingLabel="Stamping ARC PDF…"
              doneLabel="ARC Exported"
              icon={<FileDown className="w-4 h-4" />}
              className="w-full justify-center"
            />
          </MagneticButton>
          <div className="text-[10.5px] text-ink-muted bg-subtle/60 border border-line rounded-lg p-2.5">
            Stamp preview: <span className="font-mono text-ink">Prepared exclusively for {recipientName || 'Reviewer'} · ARC-•••••</span>
          </div>
        </Panel>
      </div>
    </div>
  );
};
