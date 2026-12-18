import React, { useMemo, useState } from 'react';
import {
  Eye,
  Sparkles,
  RefreshCw,
  Fingerprint,
  HelpCircle,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  MessageSquare,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { BookProject } from '../../../types';
import { useAppStore } from '../../../store/useAppStore';
import { auditBookVoices } from '../../../lib/narrative/voiceEngine';
import { getCharacterShortName } from '../../../lib/narrative/characterMatch';
import { BETA_PERSONAS, BetaReaction, runLocalBetaPanel } from '../../../lib/narrative/betaReaderEngine';
import { useStudioToolsStore } from '../../../store/useStudioToolsStore';
import { Badge, Button, Panel, SectionEyebrow } from '../../ui/Primitives';
import {
  EditorialCardSkeleton,
  GlidingTabBar,
  LiquidHeartButton,
  SkeletonHandoff,
} from '../../ui/TactileMotion';

export const VoiceDNAPanel: React.FC<{ book: BookProject }> = ({ book }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const report = useMemo(() => auditBookVoices(book), [book]);

  const [mode, setMode] = useState<'profiles' | 'blind'>('profiles');
  const [guesses, setGuesses] = useState<Record<string, string>>({});
  const [revoicing, setRevoicing] = useState<string | null>(null);
  const [revoiceResult, setRevoiceResult] = useState<{ lineId: string; charName: string; text: string } | null>(null);

  const revealedCount = Object.keys(guesses).length;
  const correctCount = Object.entries(guesses).filter(([lineId, charId]) => {
    const line = report.blindPool.find((l) => l.id === lineId);
    return line && line.speakerId === charId;
  }).length;

  const handleRevoice = async (lineId: string, originalQuote: string, targetCharId: string) => {
    const c = book.characters.find((x) => x.id === targetCharId);
    if (!c) return;
    setRevoicing(lineId);
    try {
      const r = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          model: 'gemini-3.5-flash-lite',
          autoRotate: true,
          systemPrompt: 'Rewrite a single spoken dialogue line to sound unmistakably like the requested character. Return ONLY the rewritten spoken line, no quotes, no explanation.',
          prompt: `CHARACTER: ${c.name} (${c.role}, ${c.occupation})\nVOICE TRAITS: ${c.tagline}; Traits: ${(c.personalityTraits || []).join(', ')}; Flaws: ${(c.flaws || []).join(', ')}\nORIGINAL LINE: "${originalQuote}"\nRewrite this line in ${c.name}'s distinct rhythm, diction, and subtext.`,
        }),
      });
      if (r.ok) {
        const data = await r.json();
        setRevoiceResult({ lineId, charName: c.name, text: String(data.text || '').replace(/^["“]|["”]$/g, '').trim() });
        pushToast(`Re-voiced in ${c.name}'s voice via ${data.model || 'Gemini'}.`, 'success');
      } else {
        pushToast('AI Re-voice temporarily unavailable.', 'warning');
      }
    } catch {
      pushToast('Could not reach AI proxy.', 'warning');
    } finally {
      setRevoicing(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionEyebrow>Character Voice DNA & Blind Dialogue Test</SectionEyebrow>
          <p className="text-xs text-ink-secondary mt-0.5">
            Analyzes {report.lines.length} spoken lines ({report.unassignedCount} unassigned) across your cast to catch interchangeable voices before readers do.
          </p>
        </div>
        <GlidingTabBar
          layoutId="voice-mode-pill"
          value={mode}
          onChange={setMode}
          tabs={[
            { id: 'profiles', label: 'Voice Profiles', icon: Fingerprint },
            { id: 'blind', label: 'Blind Dialogue Test', icon: Eye },
          ]}
          className="flex items-center gap-1 p-1 rounded-xl bg-subtle border border-line"
          buttonClassName="px-3 py-1 rounded-lg text-xs font-medium"
          pillClassName="bg-surface shadow-sm rounded-lg"
          activeTextClassName="text-ink"
          inactiveTextClassName="text-ink-secondary hover:text-ink"
        />
      </div>

      {mode === 'profiles' ? (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {report.profiles.map((p) => (
              <Panel key={p.characterId} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    <div className="min-w-0">
                      <div className="font-display text-base font-semibold text-ink truncate">{p.name}</div>
                      <div className="text-[10.5px] uppercase tracking-wider text-ink-muted">{p.role} · {p.lineCount} lines</div>
                    </div>
                  </div>
                  <Badge variant={p.lineCount > 0 ? 'sage' : 'default'}>
                    {p.lineCount > 0 ? `${p.avgQuoteWords}w avg` : 'Silent'}
                  </Badge>
                </div>

                {p.lineCount > 0 ? (
                  <>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      {[
                        { label: 'Formality', val: p.formalityScore },
                        { label: 'Lexical Range', val: p.lexicalDiversity },
                        { label: 'Contractions', val: p.contractionRate },
                        { label: 'Questions', val: p.questionRate },
                      ].map((m) => (
                        <div key={m.label} className="space-y-1">
                          <div className="flex justify-between">
                            <span className="text-ink-muted">{m.label}</span>
                            <span className="font-mono text-ink font-medium">{m.val}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${Math.min(100, m.val)}%`, backgroundColor: p.color }} />
                          </div>
                        </div>
                      ))}
                    </div>
                    {p.signatureWords.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {p.signatureWords.map((w) => (
                          <span key={w} className="px-2 py-0.5 rounded-full bg-subtle border border-line text-[10.5px] font-mono text-ink-secondary">
                            {w}
                          </span>
                        ))}
                      </div>
                    )}
                    {p.sampleLines[0] && (
                      <div className="text-[11.5px] font-serif italic text-ink-secondary border-l-2 pl-2.5" style={{ borderColor: p.color }}>
                        “{p.sampleLines[0].quote}”
                      </div>
                    )}
                    {p.sampleLines[0] && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={revoicing === p.sampleLines[0].id}
                        onClick={() => handleRevoice(p.sampleLines[0].id, p.sampleLines[0].quote, p.characterId)}
                      >
                        {revoicing === p.sampleLines[0].id ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                        Sharpen Voice w/ AI
                      </Button>
                    )}
                    {revoiceResult && p.sampleLines[0] && revoiceResult.lineId === p.sampleLines[0].id && (
                      <div className="text-[11px] bg-accent-soft/45 border border-accent/25 rounded-lg p-2.5 text-ink">
                        <span className="font-semibold text-accent block text-[10px] uppercase tracking-wider mb-0.5">AI Re-Voiced Suggestion</span>
                        “{revoiceResult.text}”
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[11.5px] text-ink-muted italic">
                    No attributed quoted lines detected yet. Add dialogue with {p.name.split(' ')[0]}’s name nearby to map their voice fingerprint.
                  </p>
                )}
              </Panel>
            ))}
          </div>

          {report.similarities.length > 0 && (
            <Panel className="p-4 space-y-2.5">
              <SectionEyebrow>Voice Similarity Matrix</SectionEyebrow>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {report.similarities.map((pair) => (
                  <div
                    key={`${pair.aId}-${pair.bId}`}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                      pair.flagged ? 'bg-accent-soft/40 border-accent/40' : 'bg-subtle/60 border-line'
                    }`}
                  >
                    <span className="truncate text-ink">
                      {pair.aName} ↔ {pair.bName}
                    </span>
                    <span className={`font-mono font-semibold shrink-0 ${pair.flagged ? 'text-accent' : 'text-sage'}`}>
                      {pair.similarity}% {pair.flagged ? '⚠ Similar' : 'Distinct'}
                    </span>
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </>
      ) : (
        <div className="space-y-3">
          <Panel className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <HelpCircle className="w-4 h-4 text-accent" />
              <div className="text-xs text-ink">
                <strong>Strip Names Test:</strong> Can you identify the speaker without dialogue tags? Distinct voices score high blind.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="sage">Score: {correctCount}/{revealedCount || 0} guessed</Badge>
              {revealedCount > 0 && (
                <Button size="sm" variant="ghost" onClick={() => setGuesses({})}>Reset Quiz</Button>
              )}
            </div>
          </Panel>

          {report.blindPool.length === 0 ? (
            <Panel className="p-8 text-center text-xs text-ink-muted">Add attributed dialogue lines to unlock the Blind Test.</Panel>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {report.blindPool.map((line) => {
                const picked = guesses[line.id];
                const isRight = picked === line.speakerId;
                return (
                  <Panel key={line.id} className="p-4 space-y-3">
                    <div className="text-[10.5px] uppercase tracking-wider text-ink-muted">Unattributed Excerpt · Ch. {line.chapterNumber}</div>
                    <p className="font-serif text-sm italic text-ink leading-relaxed">{line.maskedExcerpt}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {book.characters.slice(0, 5).map((c) => (
                        <button
                          key={c.id}
                          disabled={Boolean(picked)}
                          onClick={() => setGuesses((g) => ({ ...g, [line.id]: c.id }))}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                            picked === c.id
                              ? isRight
                                ? 'bg-sage-soft border-sage/50 text-sage'
                                : 'bg-accent-soft border-accent/50 text-accent'
                              : picked && line.speakerId === c.id
                              ? 'bg-sage-soft border-sage/40 text-sage'
                              : 'bg-subtle border-line text-ink-secondary hover:border-accent/40'
                          }`}
                        >
                          {getCharacterShortName(c)}
                        </button>
                      ))}
                    </div>
                    {picked && (
                      <div className={`flex items-center gap-1.5 text-[11.5px] font-medium ${isRight ? 'text-sage' : 'text-accent'}`}>
                        {isRight ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        {isRight ? `Nailed it — ${line.speakerName}` : `Actually spoken by ${line.speakerName}`}
                      </div>
                    )}
                  </Panel>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const BetaReaderPanel: React.FC<{ book: BookProject }> = ({ book }) => {
  const activeChapterId = useAppStore((s) => s.activeChapterId);
  const selectChapter = useAppStore((s) => s.selectChapter);
  const pushToast = useAppStore((s) => s.pushToast);
  const heartedIds = useStudioToolsStore((s) => s.heartedIds);
  const toggleHeart = useStudioToolsStore((s) => s.toggleHeart);

  const chapter = book.chapters.find((c) => c.id === activeChapterId) || book.chapters[0];
  const [selectedIds, setSelectedIds] = useState<string[]>(BETA_PERSONAS.map((p) => p.id));
  const [aiReactions, setAiReactions] = useState<BetaReaction[]>([]);
  const [runningAI, setRunningAI] = useState(false);

  const report = useMemo(
    () => (chapter ? runLocalBetaPanel(chapter, selectedIds) : null),
    [chapter, selectedIds],
  );

  const combined = useMemo(
    () => [...aiReactions, ...(report?.reactions || [])],
    [aiReactions, report],
  );

  const togglePersona = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]));
  };

  const handleRunAIPanel = async () => {
    if (!chapter) return;
    setRunningAI(true);
    try {
      const prose = (chapter.scenes?.map((s) => s.content).join('\n\n') || chapter.content).slice(0, 3200);
      const roster = BETA_PERSONAS.filter((p) => selectedIds.includes(p.id))
        .map((p) => `${p.id}: ${p.name} (${p.archetype} — ${p.focus})`)
        .join('\n');
      const r = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          model: 'gemini-3.5-flash-lite',
          autoRotate: true,
          jsonMode: true,
          systemPrompt: 'Simulate honest, specific beta-reader margin reactions anchored to real excerpts from the chapter. Return ONLY valid JSON.',
          prompt: `PANEL:\n${roster}\n\nCHAPTER ${chapter.number} "${chapter.title}":\n${prose}\n\nReturn JSON: {"reactions":[{"personaId":"thriller|literary|zerolore|modern|structural","sentiment":"hook|tension|confusion|drag|praise","excerpt":"short quoted line","note":"1-2 candid sentences as that reader"}]} (4-6 sharp notes).`,
        }),
      });
      if (r.ok) {
        const body = await r.json();
        const raw = String(body.text || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.reactions)) {
          const mapped: BetaReaction[] = parsed.reactions.slice(0, 6).map((x: any, idx: number) => {
            const p = BETA_PERSONAS.find((b) => b.id === x.personaId) || BETA_PERSONAS[0];
            return {
              id: `ai-beta-${Date.now()}-${idx}`,
              personaId: p.id,
              personaName: p.name,
              personaArchetype: p.archetype,
              personaColor: p.color,
              paragraphIndex: idx,
              excerpt: String(x.excerpt || '').slice(0, 120),
              sentiment: ['hook', 'tension', 'confusion', 'drag', 'praise'].includes(x.sentiment) ? x.sentiment : 'hook',
              note: String(x.note || ''),
              source: 'ai',
            };
          });
          setAiReactions(mapped);
          pushToast(`Live Beta Panel delivered ${mapped.length} reactions via ${body.model || 'Gemini'}.`, 'success');
          return;
        }
      }
      pushToast('AI Beta Panel unavailable — local heuristic reactions remain active.', 'warning');
    } catch {
      pushToast('AI Beta Panel unavailable — local heuristic reactions remain active.', 'warning');
    } finally {
      setRunningAI(false);
    }
  };

  if (!chapter || !report) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionEyebrow>Synthetic Beta-Reader Panel</SectionEyebrow>
          <p className="text-xs text-ink-secondary mt-0.5">
            Simulated reader personas drop candid margin reactions — completely separated from real human comments in Team & Review.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={chapter.id}
            onChange={(e) => {
              selectChapter(e.target.value);
              setAiReactions([]);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
          >
            {book.chapters.map((c) => (
              <option key={c.id} value={c.id}>Ch. {c.number}: {c.title}</option>
            ))}
          </select>
          <Button variant="primary" size="sm" onClick={handleRunAIPanel} disabled={runningAI}>
            {runningAI ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {runningAI ? 'Reading…' : 'Run Live AI Panel'}
          </Button>
        </div>
      </div>

      {/* Persona Selector */}
      <div className="flex flex-wrap gap-2">
        {BETA_PERSONAS.map((p) => {
          const on = selectedIds.includes(p.id);
          return (
            <button
              key={p.id}
              onClick={() => togglePersona(p.id)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-all ${
                on ? 'bg-surface border-line-strong shadow-sm' : 'bg-subtle/50 border-line opacity-55'
              }`}
            >
              <span className="w-7 h-7 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0" style={{ backgroundColor: p.color }}>
                {p.initials}
              </span>
              <div className="leading-tight">
                <div className="text-xs font-medium text-ink">{p.name}</div>
                <div className="text-[10px] text-ink-muted">{p.archetype}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Paragraph Resonance vs Confusion Curve */}
      <Panel className="p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionEyebrow>Paragraph Resonance vs. Confusion Curve</SectionEyebrow>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="text-sage font-mono">Avg Resonance: {report.avgResonance}%</span>
            <span className="text-accent font-mono">Avg Confusion: {report.avgConfusion}%</span>
          </div>
        </div>
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={report.curve} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(125,112,96,0.18)" />
              <XAxis dataKey="para" tick={{ fontSize: 11, fill: '#7d7060' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#7d7060' }} />
              <Tooltip contentStyle={{ backgroundColor: '#faf6ef', borderColor: '#d9d0c1', borderRadius: 12, fontSize: 11 }} />
              <Area type="monotone" dataKey="resonance" name="Resonance" stroke="#2e6a4f" fill="#2e6a4f" fillOpacity={0.14} strokeWidth={2} isAnimationActive={false} />
              <Area type="monotone" dataKey="tension" name="Tension" stroke="#a87528" fill="#a87528" fillOpacity={0.08} strokeWidth={2} isAnimationActive={false} />
              <Area type="monotone" dataKey="confusion" name="Confusion" stroke="#9a342d" fill="#9a342d" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* Margin Reactions with Skeleton Handoff & Liquid Heart */}
      <SkeletonHandoff
        loading={runningAI}
        idKey={`beta-${chapter.id}-${combined.length}`}
        skeleton={<EditorialCardSkeleton count={4} lines={2} />}
      >
        <div className="grid gap-3 md:grid-cols-2">
          {combined.map((r) => {
            const heartKey = `beta:${r.id}`;
            const hearted = heartedIds.includes(heartKey);
            return (
              <Panel key={r.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.personaColor }} />
                    <span className="text-xs font-semibold text-ink truncate">{r.personaName}</span>
                    <span className="text-[10.5px] text-ink-muted truncate">{r.personaArchetype}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Badge variant={r.sentiment === 'hook' || r.sentiment === 'praise' ? 'sage' : r.sentiment === 'tension' ? 'brass' : 'accent'}>
                      {r.sentiment === 'confusion' && <AlertTriangle className="w-2.5 h-2.5 inline mr-0.5" />}
                      {r.sentiment === 'hook' && <MessageSquare className="w-2.5 h-2.5 inline mr-0.5" />}
                      {r.sentiment}
                    </Badge>
                    {r.source === 'ai' && <Badge variant="sage">LIVE AI</Badge>}
                    <LiquidHeartButton
                      active={hearted}
                      onToggle={() => toggleHeart(heartKey)}
                      size="sm"
                      label={hearted ? 'Resonated' : undefined}
                    />
                  </div>
                </div>
                {r.excerpt && (
                  <div className="text-[11px] font-serif italic text-ink-secondary bg-subtle/70 border border-line rounded-lg px-2.5 py-1.5">
                    “{r.excerpt}”
                  </div>
                )}
                <p className="text-xs text-ink leading-relaxed">{r.note}</p>
              </Panel>
            );
          })}
        </div>
      </SkeletonHandoff>
    </div>
  );
};
