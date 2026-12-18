import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Replace,
  BarChart3,
  ShieldAlert,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import {
  buildSearchRegex,
  computeManuscriptAnalytics,
  searchManuscript,
} from '../../lib/text/advancedTools';
import { safeParseJson } from '../../lib/ai/characterStudio';
import { Button, Modal, Badge, SectionEyebrow } from '../ui/Primitives';

interface ContinuityIssue {
  severity: 'high' | 'medium' | 'low';
  category: string;
  excerpt: string;
  issue: string;
  suggestion: string;
}

export const GlobalStudioModal: React.FC = () => {
  const open = useStudioToolsStore((s) => s.powerModalOpen);
  const tab = useStudioToolsStore((s) => s.powerModalTab);
  const openTab = useStudioToolsStore((s) => s.openPowerModal);
  const close = useStudioToolsStore((s) => s.closePowerModal);

  const book = useActiveBook();
  const activeChapterId = useAppStore((s) => s.activeChapterId);
  const selectChapter = useAppStore((s) => s.selectChapter);
  const selectScene = useAppStore((s) => s.selectScene);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const updateScene = useAppStore((s) => s.updateScene);
  const updateChapter = useAppStore((s) => s.updateChapter);
  const createSnapshot = useAppStore((s) => s.createSnapshot);
  const pushToast = useAppStore((s) => s.pushToast);
  const aiSettings = useAppStore((s) => s.aiSettings);

  // Tab 1: Find & Replace
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regexMode, setRegexMode] = useState(false);

  // Tab 3: AI Continuity Auditor
  const [auditChapterId, setAuditChapterId] = useState(activeChapterId || book.chapters[0]?.id || '');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditModel, setAuditModel] = useState('');
  const [auditRotatedFrom, setAuditRotatedFrom] = useState<string | null>(null);
  const [auditSummary, setAuditSummary] = useState('');
  const [auditIssues, setAuditIssues] = useState<ContinuityIssue[]>([]);
  const [auditError, setAuditError] = useState('');

  useEffect(() => {
    if (open && activeChapterId) {
      setAuditChapterId(activeChapterId);
    }
  }, [open, activeChapterId]);

  const { hits, regexError } = useMemo(
    () => (open && tab === 'search' ? searchManuscript(book, query, { caseSensitive, wholeWord, regex: regexMode }) : { hits: [], regexError: false }),
    [open, tab, book, query, caseSensitive, wholeWord, regexMode]
  );

  const analytics = useMemo(
    () => (open && tab === 'analytics' ? computeManuscriptAnalytics(book) : null),
    [open, tab, book]
  );

  const handleReplaceAll = () => {
    const rx = buildSearchRegex(query, { caseSensitive, wholeWord, regex: regexMode });
    if (!rx || hits.length === 0) return;
    let totalReplaced = 0;
    let touchedChapters = 0;

    for (const ch of book.chapters) {
      let chChanged = false;
      const scenes = ch.scenes && ch.scenes.length > 0 ? ch.scenes : null;
      if (scenes) {
        for (const sc of scenes) {
          const matches = (sc.content || '').match(rx);
          if (matches && matches.length > 0) {
            if (!chChanged) {
              createSnapshot(ch.id, `Auto-backup before Replace "${query}"`);
              chChanged = true;
              touchedChapters++;
            }
            const next = (sc.content || '').replace(rx, replacement);
            updateScene(ch.id, sc.id, { content: next });
            totalReplaced += matches.length;
          }
        }
      } else {
        const matches = (ch.content || '').match(rx);
        if (matches && matches.length > 0) {
          createSnapshot(ch.id, `Auto-backup before Replace "${query}"`);
          updateChapter(ch.id, { content: (ch.content || '').replace(rx, replacement) });
          totalReplaced += matches.length;
          touchedChapters++;
        }
      }
    }
    pushToast(`Replaced ${totalReplaced} occurrence${totalReplaced === 1 ? '' : 's'} across ${touchedChapters} chapter${touchedChapters === 1 ? '' : 's'} (auto-snapshot saved).`, 'success');
  };

  const handleJumpHit = (chapterId: string, sceneId?: string) => {
    selectChapter(chapterId);
    if (sceneId) selectScene(chapterId, sceneId);
    setActiveNav('manuscript');
    close();
  };

  const handleRunContinuityAudit = async () => {
    const ch = book.chapters.find((c) => c.id === auditChapterId) || book.chapters[0];
    if (!ch) return;
    setAuditLoading(true);
    setAuditError('');
    setAuditIssues([]);
    setAuditSummary('');
    setAuditRotatedFrom(null);

    const castCanon = book.characters
      .slice(0, 12)
      .map((c) => {
        const vs = c.visualSpecs;
        const looks = vs ? `Build: ${vs.heightBuild}; Hair: ${vs.hair}; Eyes: ${vs.eyes}; Marks: ${vs.distinguishingMarks}; Wardrobe: ${vs.wardrobeSignature}` : '';
        return `- ${c.name} (${c.role}): ${c.tagline}. ${looks} Bio: ${c.bio?.slice(0, 140) || ''}`;
      })
      .join('\n');
    const codexCanon = book.codex
      .slice(0, 14)
      .map((e) => `- ${e.name} [${e.category}]: ${e.summary}`)
      .join('\n');

    const prompt = `Audit this chapter for continuity, timeline, physical-trait, name-spelling, and canon contradictions against the Cast & World Codex below.
Respond ONLY with valid JSON (no markdown fences) matching:
{"summary":"1-2 sentence assessment","issues":[{"severity":"high"|"medium"|"low","category":"Timeline|Character|Lore|Spelling|POV","excerpt":"short quote","issue":"what clashes","suggestion":"concise fix"}]}

If there are no major contradictions, still return up to 2 subtle polish checks with severity "low".

CAST CANON:
${castCanon || 'None yet'}

CODEX CANON:
${codexCanon || 'None yet'}

CHAPTER ${ch.number} — "${ch.title}" (Timeline: ${ch.timelineLabel || 'Unspecified'}):
${(ch.content || '').slice(0, 6000)}`;

    try {
      const r = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          model: aiSettings.geminiModel || 'gemini-3.5-flash-lite',
          autoRotate: true,
          jsonMode: true,
          systemPrompt: 'You are a meticulous developmental continuity editor for literary publishing. Return strict JSON only.',
          prompt,
        }),
      });
      const data = await r.json();
      if (!r.ok || !data?.text) {
        throw new Error(data?.raw?.error?.message || data?.error || `HTTP ${r.status}`);
      }
      setAuditModel(data.model || aiSettings.geminiModel);
      setAuditRotatedFrom(data.rotatedFrom || null);
      const parsed = safeParseJson(String(data.text));
      setAuditSummary(parsed.summary || 'Audit complete.');
      setAuditIssues(Array.isArray(parsed.issues) ? parsed.issues : []);
      pushToast(`Continuity audit finished via ${data.model}.`, 'success');
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Continuity audit failed.');
    } finally {
      setAuditLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Power Studio Tools"
      subtitle="Global Search & Replace · Pacing & Voice Analytics · Live AI Continuity Audit"
      maxWidth="max-w-4xl"
    >
      {/* Tab bar */}
      <div className="flex gap-1.5 p-1 rounded-xl bg-subtle border border-line mb-4">
        {[
          { id: 'search' as const, icon: Search, label: 'Find & Replace' },
          { id: 'analytics' as const, icon: BarChart3, label: 'Voice & Pacing Radar' },
          { id: 'continuity' as const, icon: ShieldAlert, label: 'AI Continuity Audit' },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => openTab(t.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                active ? 'bg-surface text-accent shadow-sm border border-line' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: GLOBAL FIND & REPLACE */}
      {tab === 'search' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">Find across all chapters</label>
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={regexMode ? 'Regex e.g. \\b(?:blue|azure)\\b' : 'Search phrase or character name…'}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">Replace with</label>
              <div className="flex gap-2">
                <input
                  value={replacement}
                  onChange={(e) => setReplacement(e.target.value)}
                  placeholder="Replacement text…"
                  className="flex-1 px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink outline-none focus:border-accent"
                />
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!query || hits.length === 0 || regexError}
                  onClick={handleReplaceAll}
                >
                  <Replace className="w-3.5 h-3.5" /> Replace All
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { label: 'Match Case', checked: caseSensitive, set: setCaseSensitive },
                { label: 'Whole Word', checked: wholeWord, set: setWholeWord },
                { label: 'Regex', checked: regexMode, set: setRegexMode },
              ].map((opt) => (
                <button
                  key={opt.label}
                  onClick={() => opt.set(!opt.checked)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                    opt.checked ? 'bg-accent-soft border-accent/40 text-accent' : 'bg-canvas border-line text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-mono text-ink-muted">
              {regexError ? <span className="text-danger">Invalid regex pattern</span> : `${hits.length}${hits.length >= 250 ? '+' : ''} match${hits.length === 1 ? '' : 'es'}`}
            </span>
          </div>

          <div className="max-h-[340px] overflow-y-auto space-y-1.5 pr-1">
            {!query.trim() ? (
              <div className="text-center py-10 text-xs text-ink-muted">
                Type a word, phrase, or regex to scan all {book.chapters.length} chapters. Bulk replace creates an automatic safety snapshot first.
              </div>
            ) : hits.length === 0 ? (
              <div className="text-center py-10 text-xs text-ink-muted">No matches found in manuscript.</div>
            ) : (
              hits.map((h, i) => (
                <button
                  key={`${h.chapterId}-${h.sceneId}-${h.index}-${i}`}
                  onClick={() => handleJumpHit(h.chapterId, h.sceneId)}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl bg-canvas border border-line hover:border-accent/40 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-semibold text-accent">
                      Ch. {h.chapterNumber} · {h.chapterTitle} {h.sceneTitle !== h.chapterTitle ? `› ${h.sceneTitle}` : ''}
                    </div>
                    <div className="text-xs font-serif text-ink-secondary mt-0.5 truncate">
                      {h.before}
                      <mark className="bg-brass-soft text-ink px-0.5 rounded font-semibold">{h.matchText}</mark>
                      {h.after}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VOICE, PACING & ECHO ANALYTICS */}
      {tab === 'analytics' && analytics && (
        <div className="space-y-5 max-h-[65vh] overflow-y-auto pr-1">
          {/* Pacing & Dialogue Heatline Chart */}
          <div className="p-4 rounded-2xl bg-canvas border border-line">
            <div className="flex items-center justify-between mb-3">
              <div>
                <SectionEyebrow>Pacing &amp; Dialogue Heatline</SectionEyebrow>
                <p className="text-xs text-ink-muted mt-0.5">Word count bars vs. Dialogue % (brass) &amp; Tension score ×10 (sage)</p>
              </div>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={analytics.chapters.map((c) => ({ ...c, tensionScaled: c.tension * 10 }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(140,120,100,0.18)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar yAxisId="left" dataKey="words" name="Words" fill="#9a342d" opacity={0.75} radius={[6, 6, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="dialoguePct" name="Dialogue %" stroke="#b88b3f" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line yAxisId="right" type="monotone" dataKey="tensionScaled" name="Tension (×10)" stroke="#4e6f5b" strokeWidth={2} strokeDasharray="4 3" dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Character Dialogue Fingerprints */}
          <div className="space-y-2">
            <SectionEyebrow>Character Dialogue Fingerprint</SectionEyebrow>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {analytics.voices.slice(0, 6).map((v) => (
                <div key={v.characterId} className="p-3.5 rounded-xl bg-canvas border border-line space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: v.color }} />
                      <span className="text-xs font-semibold text-ink truncate">{v.name}</span>
                    </div>
                    <Badge variant="default">{v.lines} lines</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-center text-[10px] font-mono bg-subtle/70 rounded-lg p-1.5">
                    <div><div className="text-ink font-bold">{v.avgWordsPerLine}</div><div className="text-ink-muted">w/line</div></div>
                    <div><div className="text-ink font-bold">{v.questionPct}%</div><div className="text-ink-muted">?</div></div>
                    <div><div className="text-ink font-bold">{v.exclaimPct}%</div><div className="text-ink-muted">!</div></div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {v.signatureWords.length > 0 ? v.signatureWords.map((w) => (
                      <span key={w} className="px-1.5 py-0.5 rounded bg-surface border border-line text-[10px] font-mono text-ink-secondary">{w}</span>
                    )) : <span className="text-[10px] text-ink-muted italic">Tag dialogue near name to profile voice</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Echo Words & Repetitive Sentence Openers */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-2">
              <SectionEyebrow>Echo Word Radar (5+ letters)</SectionEyebrow>
              <div className="flex flex-wrap gap-1.5">
                {analytics.echoWords.length > 0 ? analytics.echoWords.map((ew) => (
                  <button
                    key={ew.word}
                    onClick={() => {
                      setQuery(ew.word);
                      setWholeWord(true);
                      openTab('search');
                    }}
                    className="px-2 py-1 rounded-lg bg-surface border border-line hover:border-accent text-[11px] font-mono text-ink transition-colors"
                    title="Click to locate in Find & Replace"
                  >
                    {ew.word} <span className="text-accent font-bold">×{ew.count}</span>
                  </button>
                )) : <span className="text-xs text-ink-muted">No echo words flagged yet.</span>}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-2">
              <SectionEyebrow>Top Sentence Openers</SectionEyebrow>
              <div className="flex flex-wrap gap-1.5">
                {analytics.weakOpeners.length > 0 ? analytics.weakOpeners.map((op) => (
                  <span key={op.word} className="px-2 py-1 rounded-lg bg-brass-soft/60 border border-brass/30 text-[11px] font-mono text-ink">
                    “{op.word}…” <span className="font-bold">×{op.count}</span>
                  </span>
                )) : <span className="text-xs text-ink-muted">Strong opener variety.</span>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LIVE AI CONTINUITY AUDITOR */}
      {tab === 'continuity' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={auditChapterId}
              onChange={(e) => setAuditChapterId(e.target.value)}
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
            >
              {book.chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  Ch. {c.number} · {c.title}
                </option>
              ))}
            </select>
            <Button variant="primary" size="sm" onClick={handleRunContinuityAudit} disabled={auditLoading}>
              {auditLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {auditLoading ? 'Auditing Canon…' : 'Run Gemini Continuity Audit'}
            </Button>
          </div>

          <p className="text-[11px] text-ink-muted">
            Scans your chapter against <strong>{book.characters.length} character dossiers</strong> and <strong>{book.codex.length} World Codex entries</strong> using automatic Free Tier Gemini rotation (<span className="font-mono">3.5-flash-lite → 3.1-flash-lite → 3.6-flash → 3-flash-preview</span>).
          </p>

          {auditError && (
            <div className="p-3 rounded-xl bg-danger-soft border border-danger/30 text-xs text-danger">
              {auditError}
            </div>
          )}

          {auditSummary && (
            <div className="p-4 rounded-2xl bg-canvas border border-line space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-sage">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{auditSummary}</span>
                </div>
                {auditModel && (
                  <Badge variant="accent">
                    {auditModel}{auditRotatedFrom ? ` (rotated)` : ''}
                  </Badge>
                )}
              </div>

              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {auditIssues.length === 0 ? (
                  <div className="text-xs text-ink-muted">No contradictions detected — chapter matches canon!</div>
                ) : (
                  auditIssues.map((iss, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-surface border border-line space-y-1">
                      <div className="flex items-center gap-2">
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            iss.severity === 'high' ? 'text-danger' : iss.severity === 'medium' ? 'text-brass' : 'text-sage'
                          }`}
                        />
                        <Badge variant={iss.severity === 'high' ? 'danger' : iss.severity === 'medium' ? 'brass' : 'sage'}>
                          {iss.severity}
                        </Badge>
                        <span className="text-[11px] font-semibold text-ink">{iss.category}</span>
                      </div>
                      {iss.excerpt && (
                        <div className="text-[11px] font-serif italic text-ink-muted border-l-2 border-line pl-2">“{iss.excerpt}”</div>
                      )}
                      <div className="text-xs text-ink">{iss.issue}</div>
                      {iss.suggestion && (
                        <div className="text-[11px] text-sage font-medium">Fix: {iss.suggestion}</div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
