import React, { useState } from 'react';
import { Sparkles, Copy, Check, ArrowDownToLine, Send, Clock, Cpu } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useAuthStore, useIsVerifiedAdmin } from '../../store/useAuthStore';
import { AI_PERSONA_META, runAITask } from '../../lib/ai/aiEngine';
import { TEXT_MODEL_OPTIONS } from '../../lib/ai/modelCatalog';
import { appendTextToChapter } from '../../lib/scenes';
import { AIPersonaRole, AIProvider } from '../../types';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';

const QUICK_PROMPTS: Record<AIPersonaRole, string[]> = {
  coauthor: [
    'Continue the next two paragraphs preserving voice, pacing, and sensory detail.',
    'Expand the emotional subtext in the final exchange without melodrama.',
    'Write a vivid transitional opening beat linking this scene to dawn.',
  ],
  dev_editor: [
    'Audit scene stakes, turning points, and micro-tension across this chapter.',
    'Identify where reader momentum dips and suggest one structural cut or escalation.',
  ],
  line_editor: [
    'Tighten prose cadence, remove passive voice & filter words, keep authorial voice.',
    'Flag repetitive sentence starters and propose sharper sensory verbs.',
  ],
  dialogue_coach: [
    'Review character voices against their dossiers for subtext and distinctiveness.',
    'Rewrite the flattest line of dialogue to reveal hidden motive instead.',
  ],
  continuity: [
    'Cross-check dates, props, character locations, and Codex rules in this chapter.',
    'List any lore terms tagged on this chapter that are missing from prose.',
  ],
  art_director: [
    'Compose a print-ready, text-free oil-painted portrait prompt for the POV character.',
    'Outline a chapter-opener ornament plate and twilight color key for the illustrator.',
  ],
  researcher: [
    'Research real-world grounding for my current setting and list authentic period details with sources.',
    'Build an authenticity brief: geography, material culture, trade, and common misconceptions for my world.',
    'Suggest three historically resonant conflicts my plot could draw on, each tied to a real source.',
  ],
  publicist: [
    'Polish the back-cover blurb with sharper stakes and an unforgettable closing line.',
    'Draft three high-hook loglines and comp-title pitches for literary agents.',
  ],
};

export const AIStudioView: React.FC = () => {
  const book = useActiveBook();
  const isVerifiedAdmin = useIsVerifiedAdmin();
  const enabledProviders = useAuthStore((s) => s.systemConfig.enabled_ai_providers);
  const activeChapterId = useAppStore((s) => s.activeChapterId);
  const aiSettings = useAppStore((s) => s.aiSettings);
  const updateAISettings = useAppStore((s) => s.updateAISettings);
  const addAIRun = useAppStore((s) => s.addAIRun);
  const updateChapter = useAppStore((s) => s.updateChapter);
  const pushToast = useAppStore((s) => s.pushToast);

  const [role, setRole] = useState<AIPersonaRole>('dev_editor');
  const [chapterId, setChapterId] = useState(activeChapterId || book.chapters[0]?.id || '');
  const [providerOverride, setProviderOverride] = useState<AIProvider>(aiSettings.roleRouting[role] || aiSettings.activeProvider);
  const [modelOverride, setModelOverride] = useState<string>('');
  const [prompt, setPrompt] = useState(QUICK_PROMPTS.dev_editor[0]);
  const [output, setOutput] = useState('');
  const [metaUsed, setMetaUsed] = useState<{ provider: string; model: string; live: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const chapter = book.chapters.find((c) => c.id === chapterId);

  const handleSelectRole = (next: AIPersonaRole) => {
    setRole(next);
    setPrompt(QUICK_PROMPTS[next][0]);
    setProviderOverride(aiSettings.roleRouting[next] || aiSettings.activeProvider);
    setModelOverride('');
  };

  const activeTextModels = providerOverride !== 'offline_smart' ? TEXT_MODEL_OPTIONS[providerOverride] : [];
  const selectedModelValue =
    modelOverride ||
    (providerOverride === 'openai'
      ? aiSettings.openaiModel
      : providerOverride === 'anthropic'
      ? aiSettings.anthropicModel
      : providerOverride === 'gemini'
      ? aiSettings.geminiModel
      : providerOverride === 'ollama'
      ? aiSettings.ollamaModel
      : '');

  const handleExecute = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    const res = await runAITask({
      role,
      prompt,
      book,
      chapter,
      settings: aiSettings,
      forceProvider: providerOverride,
      forceModel: selectedModelValue || undefined,
    });
    setOutput(res.text);
    setMetaUsed({ provider: res.providerUsed, model: res.modelUsed, live: res.isLiveApi });
    addAIRun({
      provider: res.providerUsed,
      model: res.modelUsed,
      role,
      chapterId: chapter?.id,
      prompt,
      output: res.text,
      applied: false,
    });
    setLoading(false);
  };

  return (
    <div className="p-5 lg:p-8 max-w-[1440px] mx-auto space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionEyebrow>Multi-Provider AI Hub</SectionEyebrow>
          <h2 className="font-display text-4xl font-semibold text-ink">AI Co-Author & Editorial Suite</h2>
          <p className="text-xs text-ink-muted mt-1">
            Route drafting, developmental critique, continuity checks, and visual prompts to OpenAI, Anthropic, Gemini, Ollama, or the local studio fallback.
          </p>
        </div>
        <Badge variant="brass">
          <Cpu className="w-3 h-3" /> Active Default: {aiSettings.activeProvider === 'offline_smart' ? 'Local Smart Fallback' : aiSettings.activeProvider.toUpperCase()}
        </Badge>
      </div>

      {/* Persona Selector Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2.5">
        {(Object.keys(AI_PERSONA_META) as AIPersonaRole[]).map((r) => {
          const meta = AI_PERSONA_META[r];
          const active = r === role;
          return (
            <button
              key={r}
              onClick={() => handleSelectRole(r)}
              className={`p-3 rounded-2xl border text-left transition-all ${
                active ? 'bg-surface border-accent shadow-editorial' : 'bg-elevated border-line hover:border-line-strong'
              }`}
            >
              <Badge variant={active ? 'accent' : 'default'}>{meta.badge}</Badge>
              <div className="text-xs font-semibold text-ink mt-2 leading-tight">{meta.label}</div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Composer */}
        <Panel className="xl:col-span-7 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-2xl font-semibold text-ink">{AI_PERSONA_META[role].label}</h3>
              <p className="text-xs text-ink-muted">{AI_PERSONA_META[role].description}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Context Chapter</label>
              <select value={chapterId} onChange={(e) => setChapterId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink">
                <option value="">Entire Book Metadata</option>
                {book.chapters.map((c) => (
                  <option key={c.id} value={c.id}>Ch. {c.number}: {c.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">AI Provider</label>
              <select
                value={providerOverride}
                onChange={(e) => {
                  const next = e.target.value as AIProvider;
                  setProviderOverride(next);
                  setModelOverride('');
                }}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
              >
                {(['offline_smart', 'openai', 'anthropic', 'gemini', 'ollama'] as AIProvider[])
                  .filter((p) => isVerifiedAdmin || enabledProviders.includes(p))
                  .map((p) => (
                    <option key={p} value={p}>
                      {p === 'offline_smart'
                        ? 'Offline Smart Analyzer (Instant)'
                        : p === 'openai'
                          ? 'OpenAI (Primary)'
                          : p === 'anthropic'
                            ? 'Anthropic Claude'
                            : p === 'gemini'
                              ? 'Google Gemini'
                              : 'Local Ollama'}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Model Variant</label>
              {activeTextModels.length > 0 ? (
                <select
                  value={selectedModelValue}
                  onChange={(e) => {
                    const next = e.target.value;
                    setModelOverride(next);
                    if (providerOverride === 'openai') updateAISettings({ openaiModel: next });
                    else if (providerOverride === 'anthropic') updateAISettings({ anthropicModel: next });
                    else if (providerOverride === 'gemini') updateAISettings({ geminiModel: next });
                    else if (providerOverride === 'ollama') updateAISettings({ ollamaModel: next });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-line font-mono text-xs text-ink"
                >
                  {activeTextModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} · {m.note}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-subtle border border-line text-xs text-ink-muted">
                  Local Deterministic Engine
                </div>
              )}
            </div>
          </div>

          <div>
            <SectionEyebrow className="mb-1.5">Prompt Templates</SectionEyebrow>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS[role].map((qp, idx) => (
                <button
                  key={idx}
                  onClick={() => setPrompt(qp)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-subtle hover:bg-line text-ink-secondary text-left transition-colors"
                >
                  {qp}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Instruction Prompt</label>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-canvas border border-line text-sm text-ink leading-relaxed"
            />
          </div>

          <Button variant="primary" size="lg" disabled={loading} onClick={handleExecute}>
            {loading ? <Sparkles className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {loading ? 'Generating Studio Response…' : `Run ${AI_PERSONA_META[role].label}`}
          </Button>

          {output && (
            <div className="mt-4 pt-4 border-t border-line space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant={metaUsed?.live ? 'sage' : 'brass'}>
                    {metaUsed?.live ? 'Live API' : 'Local Studio Engine'} · {metaUsed?.model}
                  </Badge>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      navigator.clipboard?.writeText(output);
                      setCopied(true);
                      pushToast('Copied AI output.', 'success');
                      setTimeout(() => setCopied(false), 1600);
                    }}
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-sage" /> : <Copy className="w-3.5 h-3.5" />} Copy
                  </Button>
                  {chapter && role === 'coauthor' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const clean = output.split('\n—\n*Offline Studio Note')[0].trim();
                        updateChapter(chapter.id, appendTextToChapter(chapter, clean));
                        pushToast(`Appended output to Ch. ${chapter.number}.`, 'success');
                      }}
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" /> Append to Chapter
                    </Button>
                  )}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-canvas border border-line text-xs text-ink-secondary whitespace-pre-wrap leading-relaxed font-serif text-[14.5px]">
                {output}
              </div>
            </div>
          )}
        </Panel>

        {/* History Log */}
        <Panel className="xl:col-span-5 p-6 flex flex-col max-h-[680px]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <SectionEyebrow>Audit Trail</SectionEyebrow>
              <h3 className="font-display text-2xl font-semibold text-ink">AI Run History ({book.aiHistory.length})</h3>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {book.aiHistory.map((run) => (
              <div
                key={run.id}
                onClick={() => {
                  setOutput(run.output);
                  setMetaUsed({ provider: run.provider, model: run.model, live: run.provider !== 'offline_smart' });
                }}
                className="p-3.5 rounded-xl bg-canvas border border-line hover:border-line-strong cursor-pointer space-y-1.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="accent">{AI_PERSONA_META[run.role]?.label || run.role}</Badge>
                  <span className="text-[10px] text-ink-muted flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {new Date(run.timestamp).toLocaleDateString()}
                  </span>
                </div>
                <div className="text-xs font-medium text-ink line-clamp-1">{run.prompt}</div>
                <p className="text-[11px] text-ink-muted line-clamp-2">{run.output}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
};
