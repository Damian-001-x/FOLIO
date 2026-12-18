import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Sparkles,
  ArrowUpRight,
  CheckCircle2,
  BookPlus,
  RefreshCw,
  Target,
  AlertTriangle,
  Link2,
  Plus,
} from 'lucide-react';
import { BookProject } from '../../../types';
import { useAppStore } from '../../../store/useAppStore';
import { CanonFinding, runCanonAndChekhovScan } from '../../../lib/narrative/canonEngine';
import { Badge, Button, Panel, SectionEyebrow } from '../../ui/Primitives';
import { EditorialCardSkeleton, MagneticButton, SkeletonHandoff } from '../../ui/TactileMotion';

async function callGeminiJson(prompt: string, systemPrompt: string): Promise<{ data: any; model: string } | null> {
  try {
    const r = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'gemini', model: 'gemini-3.5-flash-lite', autoRotate: true, jsonMode: true, systemPrompt, prompt }),
    });
    if (!r.ok) return null;
    const body = await r.json();
    const raw = String(body.text || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return { data: JSON.parse(raw), model: body.model || 'gemini-3.5-flash-lite' };
  } catch {
    return null;
  }
}

export const CanonGuardPanel: React.FC<{ book: BookProject }> = ({ book }) => {
  const selectChapter = useAppStore((s) => s.selectChapter);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const createCodexEntry = useAppStore((s) => s.createCodexEntry);
  const pushToast = useAppStore((s) => s.pushToast);

  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [aiFindings, setAiFindings] = useState<CanonFinding[]>([]);
  const [scanningAI, setScanningAI] = useState(false);

  const scan = useMemo(() => runCanonAndChekhovScan(book), [book]);
  const allFindings = useMemo(
    () => [...aiFindings, ...scan.findings].filter((f) => !dismissedIds.includes(f.id)),
    [aiFindings, scan.findings, dismissedIds],
  );

  const handleDeepAIScan = async () => {
    setScanningAI(true);
    try {
      const digest = book.chapters
        .map((c) => `CH ${c.number} "${c.title}" (${c.timelineLabel}): ${(c.scenes?.map((s) => s.content).join(' ') || c.content).slice(0, 700)}`)
        .join('\n\n');
      const cast = book.characters.map((c) => `${c.name} (${c.role}, ${c.status}): ${c.tagline}`).join('\n');
      const lore = book.codex.slice(0, 12).map((e) => `${e.name} [${e.category}]: ${e.summary}`).join('\n');
      const out = await callGeminiJson(
        `Audit this manuscript for subtle continuity, timeline, knowledge-leak, or physical descriptor contradictions.\n\nCAST:\n${cast}\n\nCODEX:\n${lore}\n\nEXCERPTS:\n${digest}\n\nReturn JSON: {"findings":[{"severity":"conflict|warning|info","title":"...","detail":"...","chapterNumber":1,"excerpt":"...","suggestedFix":"..."}]} (max 5 crisp, genuine observations).`,
        'You are a continuity editor and plot-hole firewall for literary fiction. Respond ONLY with valid JSON.',
      );
      if (out?.data && Array.isArray(out.data.findings)) {
        const mapped: CanonFinding[] = out.data.findings.slice(0, 6).map((x: any, idx: number) => {
          const chNum = Number(x.chapterNumber) || 1;
          const ch = book.chapters.find((c) => c.number === chNum) || book.chapters[0];
          return {
            id: `ai-canon-${Date.now()}-${idx}`,
            severity: x.severity === 'conflict' || x.severity === 'warning' ? x.severity : 'info',
            category: 'AI Continuity',
            title: String(x.title || 'Continuity observation'),
            detail: String(x.detail || ''),
            chapterId: ch?.id || '',
            chapterNumber: ch?.number || chNum,
            excerpt: String(x.excerpt || '').slice(0, 160),
            suggestedFix: x.suggestedFix ? String(x.suggestedFix) : undefined,
            source: 'ai',
          };
        });
        setAiFindings(mapped);
        pushToast(`Deep Canon scan complete via ${out.model} (${mapped.length} notes).`, 'success');
      } else {
        pushToast('Live Gemini continuity pass unavailable — deterministic Canon Guard scan stays active.', 'warning');
      }
    } finally {
      setScanningAI(false);
    }
  };

  const conflicts = allFindings.filter((f) => f.severity === 'conflict').length;
  const warnings = allFindings.filter((f) => f.severity === 'warning').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionEyebrow>Continuity & Plot-Hole Firewall</SectionEyebrow>
          <p className="text-xs text-ink-secondary mt-0.5">
            Cross-references {scan.checkedChapters} chapters, {book.characters.length} cast dossiers, and {scan.codexTermsChecked} Codex entries for drift, timeline slips, and missing lore links.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={conflicts > 0 ? 'accent' : 'sage'}>
            {conflicts} conflicts · {warnings} warnings
          </Badge>
          <MagneticButton maxOffset={3.5}>
            <Button variant="primary" size="sm" onClick={handleDeepAIScan} disabled={scanningAI}>
              {scanningAI ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {scanningAI ? 'Scanning…' : 'Deep AI Canon Pass'}
            </Button>
          </MagneticButton>
        </div>
      </div>

      <SkeletonHandoff
        loading={scanningAI}
        idKey={`canon-${allFindings.length}-${aiFindings.length}`}
        skeleton={<EditorialCardSkeleton count={4} lines={2} />}
      >
      {allFindings.length === 0 ? (
        <Panel className="p-8 text-center">
          <CheckCircle2 className="w-8 h-8 text-sage mx-auto mb-2" />
          <div className="font-display text-lg font-semibold text-ink">Canon is Clean</div>
          <p className="text-xs text-ink-secondary mt-1">
            No descriptor drift, deceased-cast slips, or Codex casing issues detected across the manuscript.
          </p>
        </Panel>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {allFindings.map((f) => (
            <Panel key={f.id} className="p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge variant={f.severity === 'conflict' ? 'accent' : f.severity === 'warning' ? 'brass' : 'default'}>
                      {f.severity === 'conflict' ? <ShieldAlert className="w-3 h-3 mr-1 inline" /> : <AlertTriangle className="w-3 h-3 mr-1 inline" />}
                      {f.category}
                    </Badge>
                    <Badge variant={f.source === 'ai' ? 'sage' : 'default'}>
                      {f.source === 'ai' ? 'AI Pass' : `Ch. ${f.chapterNumber}`}
                    </Badge>
                  </div>
                </div>
                <div className="font-medium text-sm text-ink">{f.title}</div>
                <p className="text-xs text-ink-secondary leading-relaxed">{f.detail}</p>
                {f.excerpt && (
                  <div className="text-[11px] font-serif italic text-ink-secondary bg-subtle/70 border border-line rounded-lg px-2.5 py-1.5">
                    “{f.excerpt}”
                  </div>
                )}
                {f.suggestedFix && (
                  <div className="text-[11px] text-sage bg-sage-soft/50 border border-sage/20 rounded-lg px-2.5 py-1.5">
                    <span className="font-semibold">Fix idea:</span> {f.suggestedFix}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-line">
                {f.chapterId && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      selectChapter(f.chapterId);
                      setActiveNav('manuscript');
                    }}
                  >
                    <ArrowUpRight className="w-3 h-3" /> Jump to Ch. {f.chapterNumber}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    createCodexEntry({
                      name: f.title.slice(0, 42),
                      category: 'history',
                      summary: f.detail.slice(0, 140),
                      details: `Promoted from Canon Guard (Ch. ${f.chapterNumber}):\n${f.excerpt}`,
                      tags: ['canon-rule'],
                      relatedIds: [],
                      color: '#a87528',
                      spellcheckSafe: true,
                    });
                    setDismissedIds((prev) => [...prev, f.id]);
                    pushToast('Saved rule into World Codex & resolved alert.', 'success');
                  }}
                >
                  <BookPlus className="w-3 h-3" /> Update Canon
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDismissedIds((prev) => [...prev, f.id]);
                    pushToast('Finding dismissed.', 'info');
                  }}
                >
                  <CheckCircle2 className="w-3 h-3" /> Dismiss
                </Button>
              </div>
            </Panel>
          ))}
        </div>
      )}
      </SkeletonHandoff>
    </div>
  );
};

export const ChekhovLedgerPanel: React.FC<{ book: BookProject }> = ({ book }) => {
  const selectChapter = useAppStore((s) => s.selectChapter);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const pushToast = useAppStore((s) => s.pushToast);

  const scan = useMemo(() => runCanonAndChekhovScan(book), [book]);
  const [customMotifs, setCustomMotifs] = useState<Array<{ id: string; motif: string; note: string; status: 'dangling' | 'paid_off' }>>([]);
  const [newMotif, setNewMotif] = useState('');
  const [newNote, setNewNote] = useState('');
  const [filter, setFilter] = useState<'all' | 'dangling' | 'echoed' | 'paid_off'>('all');

  const threads = useMemo(() => {
    const base = scan.threads.filter((t) => filter === 'all' || t.status === filter);
    return base;
  }, [scan.threads, filter]);

  const counts = {
    dangling: scan.threads.filter((t) => t.status === 'dangling').length + customMotifs.filter((c) => c.status === 'dangling').length,
    echoed: scan.threads.filter((t) => t.status === 'echoed').length,
    paid_off: scan.threads.filter((t) => t.status === 'paid_off').length + customMotifs.filter((c) => c.status === 'paid_off').length,
  };

  const addCustom = () => {
    if (!newMotif.trim()) return;
    setCustomMotifs((p) => [{ id: `cm-${Date.now()}`, motif: newMotif.trim(), note: newNote.trim() || 'Tracked author setup.', status: 'dangling' }, ...p]);
    setNewMotif('');
    setNewNote('');
    pushToast('Added setup to Chekhov Ledger.', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionEyebrow>Chekhov’s Gun & Foreshadowing Ledger</SectionEyebrow>
          <p className="text-xs text-ink-secondary mt-0.5">
            Maps every recurring relic, clue, promise, and warning across <strong className="text-ink">Plant → Echo → Payoff</strong> ribbons so no gun stays unfired.
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['all', 'dangling', 'echoed', 'paid_off'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                filter === k ? 'bg-accent-soft text-accent border-accent/40' : 'bg-surface text-ink-secondary border-line hover:bg-subtle'
              }`}
            >
              {k === 'all' ? `All (${scan.threads.length})` : k === 'dangling' ? `Dangling (${counts.dangling})` : k === 'echoed' ? `Echoed (${counts.echoed})` : `Paid Off (${counts.paid_off})`}
            </button>
          ))}
        </div>
      </div>

      {/* Add custom foreshadowing setup */}
      <Panel className="p-3.5 flex flex-wrap items-center gap-2">
        <Target className="w-4 h-4 text-accent shrink-0" />
        <input
          value={newMotif}
          onChange={(e) => setNewMotif(e.target.value)}
          placeholder="Track a custom setup (e.g., 'Broken silver locket')…"
          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-subtle border border-line text-xs text-ink outline-none focus:border-accent/50"
        />
        <input
          value={newNote}
          onChange={(e) => setNewNote(e.target.value)}
          placeholder="Planned payoff note…"
          className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-subtle border border-line text-xs text-ink outline-none focus:border-accent/50"
        />
        <Button size="sm" variant="primary" onClick={addCustom}>
          <Plus className="w-3.5 h-3.5" /> Track Setup
        </Button>
      </Panel>

      {customMotifs.length > 0 && (
        <div className="grid gap-2.5 md:grid-cols-2">
          {customMotifs.map((c) => (
            <Panel key={c.id} className="p-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-xs text-ink truncate">{c.motif}</span>
                  <Badge variant={c.status === 'paid_off' ? 'sage' : 'accent'}>{c.status === 'paid_off' ? 'Paid Off' : 'Dangling'}</Badge>
                </div>
                <p className="text-[11px] text-ink-secondary truncate mt-0.5">{c.note}</p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setCustomMotifs((prev) =>
                    prev.map((x) => (x.id === c.id ? { ...x, status: x.status === 'paid_off' ? 'dangling' : 'paid_off' } : x)),
                  )
                }
              >
                {c.status === 'paid_off' ? 'Reopen' : 'Mark Paid Off'}
              </Button>
            </Panel>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {threads.map((t) => (
          <Panel key={t.id} className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="w-3.5 h-3.5 text-accent" />
                <span className="font-display text-base font-semibold text-ink">{t.motif}</span>
                <Badge>{t.category}</Badge>
              </div>
              <Badge variant={t.status === 'paid_off' ? 'sage' : t.status === 'echoed' ? 'brass' : 'accent'}>
                {t.status === 'paid_off' ? 'Paid Off' : t.status === 'echoed' ? 'In Flight (Echoed)' : 'Dangling Setup'}
              </Badge>
            </div>

            {/* Chapter ribbon */}
            <div className="flex flex-wrap items-center gap-2">
              {t.occurrences.map((occ, i) => (
                <button
                  key={`${t.id}-${occ.chapterId}-${i}`}
                  onClick={() => {
                    selectChapter(occ.chapterId);
                    setActiveNav('manuscript');
                  }}
                  className="group text-left px-3 py-2 rounded-xl bg-subtle/80 hover:bg-accent-soft/50 border border-line hover:border-accent/40 transition-colors max-w-xs"
                >
                  <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-semibold">
                    <span
                      className={
                        occ.stage === 'plant'
                          ? 'text-accent'
                          : occ.stage === 'payoff'
                          ? 'text-sage'
                          : 'text-ink-muted'
                      }
                    >
                      {occ.stage === 'plant' ? '● Plant' : occ.stage === 'payoff' ? '✦ Payoff' : '○ Echo'}
                    </span>
                    <span className="text-ink-muted">· Ch. {occ.chapterNumber}</span>
                  </div>
                  <div className="text-[11px] font-serif italic text-ink-secondary line-clamp-2 mt-0.5">“{occ.excerpt}”</div>
                </button>
              ))}
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
};
