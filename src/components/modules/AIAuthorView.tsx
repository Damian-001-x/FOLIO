import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  CircleAlert,
  LoaderCircle,
  Pause,
  Play,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { useActiveBook, useAppStore } from '../../store/useAppStore';
import { runAITask } from '../../lib/ai/aiEngine';
import { safeParseJson } from '../../lib/ai/characterStudio';
import { AIProvider, BookProject, Chapter } from '../../types';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';

interface AuthorProfile {
  enabled: boolean;
  authorized: boolean;
  brief: string;
  chaptersPerPass: number;
}

interface AuthorPlanChapter {
  number: number;
  title: string;
  synopsis: string;
  timelineLabel?: string;
  targetWords?: number;
  tensionScore?: number;
}

interface AuthorPlan {
  assessment?: string;
  requiredInput?: string[];
  chapters?: AuthorPlanChapter[];
  nextDirective?: string;
}

const DEFAULT_PROFILE: AuthorProfile = { enabled: false, authorized: false, brief: '', chaptersPerPass: 1 };
const PROFILE_STORAGE_KEY = 'folio_ai_author_profiles_v1';

function loadProfiles(): Record<string, AuthorProfile> {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function countWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function getBookRequirements(book: BookProject, brief: string) {
  const requirements: string[] = [];
  if (!book.title.trim()) requirements.push('Give this book a title in Book Portfolios.');
  if (!book.genre.trim()) requirements.push('Choose or enter a genre so the author can set appropriate expectations.');
  const hasPremise = Boolean(brief.trim() || book.metadata.logline.trim() || book.metadata.backCoverBlurb.trim());
  if (!hasPremise && !book.chapters.some((chapter) => chapter.content.trim() || chapter.synopsis.trim())) {
    requirements.push('Provide a premise, logline, or author brief. The AI can develop the plot and cast from that starting point.');
  }
  return requirements;
}

export const AIAuthorView: React.FC = () => {
  const book = useActiveBook();
  const aiSettings = useAppStore((s) => s.aiSettings);
  const createChapter = useAppStore((s) => s.createChapter);
  const updateChapter = useAppStore((s) => s.updateChapter);
  const addAIRun = useAppStore((s) => s.addAIRun);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const stopRequested = useRef(false);

  const [profiles, setProfiles] = useState<Record<string, AuthorProfile>>(loadProfiles);
  const profile = profiles[book.id] || DEFAULT_PROFILE;
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string[]>([]);
  const [report, setReport] = useState('');
  const [requiredInput, setRequiredInput] = useState<string[]>([]);
  const [lastRunAt, setLastRunAt] = useState('');

  const updateProfile = (patch: Partial<AuthorProfile>) => {
    setProfiles((current) => {
      const next = { ...current, [book.id]: { ...(current[book.id] || DEFAULT_PROFILE), ...patch } };
      try {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Local preferences are optional; authoring work itself is persisted in the book store.
      }
      return next;
    });
  };

  const selectedProvider: AIProvider = aiSettings.roleRouting.coauthor || aiSettings.activeProvider;
  const proseProvider: AIProvider = selectedProvider === 'offline_smart' ? 'gemini' : selectedProvider;
  const providerLabel = proseProvider === 'gemini' ? 'Gemini' : proseProvider === 'openai' ? 'OpenAI' : proseProvider === 'anthropic' ? 'Anthropic' : 'Ollama';
  const totalWords = useMemo(() => book.chapters.reduce((sum, chapter) => sum + countWords(chapter.content), 0), [book.chapters]);
  const plannedCount = book.chapters.filter((chapter) => chapter.synopsis.trim()).length;
  const draftedCount = book.chapters.filter((chapter) => countWords(chapter.content) >= Math.max(250, chapter.targetWords * 0.72)).length;
  const targetChapterCount = Math.max(1, Math.ceil(book.targetTotalWords / 3200));
  const localRequirements = getBookRequirements(book, profile.brief);

  const getLatestBook = () => useAppStore.getState().books.find((item) => item.id === book.id) || book;

  const requestPlan = async (prompt: string): Promise<AuthorPlan> => {
    const systemPrompt = [
      'You are FOLIO AI Author, a professional novelist and story-development director autonomously managing this specific book.',
      'Treat the supplied manuscript, current outline, character dossiers, Codex, plot threads, and timeline as canon. Preserve existing chapter titles, plot facts, character motives, voice, and continuity. Never replace finished prose or contradict it.',
      'Only ask the author for information that is genuinely blocking; make sensible craft decisions for all other gaps. Return strict JSON only with keys: assessment, requiredInput (string array; empty when not blocked), nextDirective, chapters (array of objects with number, title, synopsis, timelineLabel, targetWords, tensionScore).',
      'Create strong cause-and-effect, escalating stakes, purposeful scene turns, character-specific choices, and an ending that advances this book rather than generic genre filler. Keep synopsis and timeline concise and concrete.',
    ].join(' ');
    const model = aiSettings.geminiModel || 'gemini-3.5-flash-lite';
    let responseText = '';
    let serverError = '';

    try {
      const response = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'gemini', model, autoRotate: true, jsonMode: true, systemPrompt, prompt }),
      });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.text) responseText = String(data.text);
      else if (data?.error || data?.raw?.error?.message) serverError = String(data.error || data.raw.error.message);
    } catch {
      // Try the author’s own Gemini key below if the server proxy is unavailable.
    }

    if (!responseText && aiSettings.geminiKey.trim()) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(aiSettings.geminiKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: aiSettings.temperature },
          }),
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error?.message || `Gemini planning request failed (HTTP ${response.status}).`);
      responseText = data?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || '').join('') || '';
    }

    if (!responseText) {
      throw new Error(serverError || 'AI Author needs Gemini. Add a Gemini key in Settings → AI Hub or configure GEMINI_API_KEY on the server.');
    }
    return safeParseJson(responseText) as AuthorPlan;
  };

  const buildPlanningPrompt = (currentBook: BookProject, authorBrief: string, mode: 'start' | 'fill' | 'continue') => {
    const existingChapters = currentBook.chapters.map((chapter) =>
      `Ch. ${chapter.number} | ${chapter.title} | synopsis: ${chapter.synopsis || '[NEEDS PLAN]'} | words: ${countWords(chapter.content)} | ending: ${(chapter.content || '').slice(-500) || '[not drafted]'}`
    ).join('\n');
    const cast = currentBook.characters.slice(0, 18).map((character) =>
      `- ${character.name} (${character.role}, ${character.status}): ${character.tagline}; wants ${character.psychology.coreDesire}; fears ${character.psychology.coreFear}`
    ).join('\n');
    const codex = currentBook.codex.slice(0, 20).map((item) =>
      `- ${item.name} [${item.category}]: ${item.summary}; rules: ${(item.details || '').slice(0, 260)}`
    ).join('\n');
    const threads = currentBook.plotThreads.slice(0, 12).map((thread) => `- ${thread.name} (${thread.type}): ${thread.description}`).join('\n');
    const synopsisTarget = Math.max(1, Math.ceil(currentBook.targetTotalWords / 3200));
    const modeInstruction = mode === 'start'
      ? `Design the initial outline in up to ${Math.min(8, synopsisTarget)} sequential chapters, beginning at chapter 1. Return chapter synopses that build into a coherent complete story. This outline can be extended in later passes.`
      : mode === 'fill'
        ? 'Return chapter plans only for existing chapters marked [NEEDS PLAN]. Preserve their chapter numbers and current titles unless a title is an Untitled placeholder. Do not create duplicate chapter numbers.'
        : `Continue the existing outline with up to ${Math.min(8, Math.max(1, synopsisTarget - currentBook.chapters.length))} new sequential chapters after chapter ${currentBook.chapters.length}. Do not repeat or rewrite completed chapters.`;

    return [
      `AUTHORING MODE: ${modeInstruction}`,
      `BOOK: “${currentBook.title}” (${currentBook.genre}); target ${currentBook.targetTotalWords.toLocaleString()} words across about ${synopsisTarget} chapters.`,
      `AUTHOR BRIEF / CREATIVE BOUNDARIES:\n${authorBrief || currentBook.metadata.logline || currentBook.metadata.backCoverBlurb || 'Use the established manuscript and canon as the creative brief.'}`,
      `LOGLINE: ${currentBook.metadata.logline || 'Not set.'}`,
      `EXISTING CHAPTERS (canon; never overwrite completed prose):\n${existingChapters || 'No chapters yet.'}`,
      `CAST BIBLE:\n${cast || 'No characters established yet.'}`,
      `WORLD CODEX:\n${codex || 'No Codex entries yet.'}`,
      `PLOT THREADS:\n${threads || 'No plot threads recorded.'}`,
      `STORY BEATS:\n${currentBook.storyBeats.slice(0, 24).map((beat) => `- ${beat.act} · ${beat.label}: ${beat.description}`).join('\n') || 'No beats recorded.'}`,
      'If a user detail is not specified, invent a fitting option consistent with the book. Only place questions in requiredInput when a missing decision prevents a coherent next step.',
    ].join('\n\n');
  };

  const applyOutline = (plan: AuthorPlan, mode: 'start' | 'fill' | 'continue') => {
    const latest = getLatestBook();
    const chapters = Array.isArray(plan.chapters) ? plan.chapters : [];
    if (!chapters.length) throw new Error('AI Author returned no usable chapter plan. Please run the pass again.');
    if (mode === 'fill') {
      for (const item of chapters) {
        const existing = getLatestBook().chapters.find((chapter) => chapter.number === Number(item.number));
        if (!existing || existing.synopsis.trim()) continue;
        updateChapter(existing.id, {
          title: existing.title.startsWith('Untitled') && item.title?.trim() ? item.title.trim() : existing.title,
          synopsis: String(item.synopsis || '').trim(),
          timelineLabel: String(item.timelineLabel || existing.timelineLabel || 'Unscheduled'),
          targetWords: Math.min(7000, Math.max(500, Number(item.targetWords) || existing.targetWords || 3200)),
          tensionScore: Math.min(10, Math.max(1, Number(item.tensionScore) || existing.tensionScore)),
          status: existing.content.trim() ? existing.status : 'outline',
        });
      }
      return;
    }

    const startingNumber = mode === 'start' ? 1 : latest.chapters.length + 1;
    for (const [index, item] of chapters.entries()) {
      if (stopRequested.current) return;
      const itemNumber = Number(item.number) || startingNumber + index;
      const existing = getLatestBook().chapters.find((chapter) => chapter.number === itemNumber);
      if (existing) continue;
      createChapter();
      const afterCreate = getLatestBook();
      const created = afterCreate.chapters[afterCreate.chapters.length - 1];
      if (!created) continue;
      updateChapter(created.id, {
        title: String(item.title || `Chapter ${created.number}`).trim(),
        synopsis: String(item.synopsis || '').trim(),
        timelineLabel: String(item.timelineLabel || 'Unscheduled').trim(),
        targetWords: Math.min(7000, Math.max(500, Number(item.targetWords) || 3200)),
        tensionScore: Math.min(10, Math.max(1, Number(item.tensionScore) || 5)),
        status: 'outline',
      });
    }
  };

  const runAuthoringPass = async () => {
    if (running) return;
    const startBook = getLatestBook();
    const missing = getBookRequirements(startBook, profile.brief);
    setRequiredInput(missing);
    if (missing.length) {
      setReport('AI Author paused before making changes. Add the required book information, then run another pass.');
      return;
    }
    if (!profile.authorized) {
      setReport('Authorize AI Author to add plans and drafts to this book before activation. It will not replace existing chapter text.');
      return;
    }

    stopRequested.current = false;
    setRunning(true);
    setProgress([]);
    setReport('AI Author is reviewing the manuscript, story plan, cast, and Codex before choosing the next safe actions.');
    setRequiredInput([]);
    const addProgress = (line: string) => setProgress((current) => [...current, line]);

    try {
      let currentBook = getLatestBook();
      const targetChapters = Math.max(1, Math.ceil(currentBook.targetTotalWords / 3200));
      const missingSynopsis = currentBook.chapters.some((chapter) => !chapter.synopsis.trim());
      const hasAnyOutline = currentBook.chapters.some((chapter) => chapter.synopsis.trim());
      const hasWorkToDraft = currentBook.chapters.some((chapter) => {
        const words = countWords(chapter.content);
        return chapter.synopsis.trim() && words < Math.max(250, chapter.targetWords * 0.72);
      });
      let planMode: 'start' | 'fill' | 'continue' | null = null;
      if (!currentBook.chapters.length) planMode = 'start';
      else if (missingSynopsis && !hasAnyOutline) planMode = 'fill';
      else if (missingSynopsis) planMode = 'fill';
      else if (!hasWorkToDraft && currentBook.chapters.length < targetChapters) planMode = 'continue';

      if (planMode) {
        addProgress(planMode === 'fill' ? 'Completing missing chapter plans without changing existing text…' : planMode === 'continue' ? 'Planning the next story arc after the drafted chapters…' : 'Building the initial chapter outline from your book brief…');
        const plan = await requestPlan(buildPlanningPrompt(currentBook, profile.brief, planMode));
        if (stopRequested.current) return;
        const questions = Array.isArray(plan.requiredInput) ? plan.requiredInput.map((item) => String(item).trim()).filter(Boolean) : [];
        if (questions.length) {
          setRequiredInput(questions);
          setReport(plan.assessment || 'The AI Author needs a few decisions before it can continue. Answer the questions below in the Author Brief, then resume.');
          return;
        }
        applyOutline(plan, planMode);
        currentBook = getLatestBook();
        addProgress(planMode === 'fill' ? 'Chapter synopses and timeline notes have been added.' : `${plan.chapters?.length || 0} chapter plans have been added to the binder.`);
      }

      for (let index = 0; index < profile.chaptersPerPass; index += 1) {
        if (stopRequested.current) break;
        currentBook = getLatestBook();
        const nextChapter = currentBook.chapters.find((chapter) => {
          if (!chapter.synopsis.trim()) return false;
          const words = countWords(chapter.content);
          return words < Math.max(250, chapter.targetWords * 0.72);
        });
        if (!nextChapter) break;
        const existingWords = countWords(nextChapter.content);
        const remainingWords = Math.max(500, nextChapter.targetWords - existingWords);
        addProgress(`${existingWords ? 'Continuing' : 'Drafting'} Chapter ${nextChapter.number}: ${nextChapter.title}…`);
        const prompt = [
          `Write the next complete chapter draft for “${currentBook.title}”, using its established manuscript and story canon as your primary authority.`,
          `Chapter ${nextChapter.number}: “${nextChapter.title}”. Planned synopsis: ${nextChapter.synopsis}`,
          `Timeline: ${nextChapter.timelineLabel}. Target: approximately ${Math.min(5000, remainingWords)} new words.`,
          existingWords
            ? `This chapter already contains ${existingWords} words. Continue from its final sentence without repeating any existing text. Continue the exact POV, tense, voice, and scene situation.`
            : 'This chapter has no prose yet. Begin in scene, establish the POV and immediate desire, and advance the synopsis through causally connected beats.',
          'Return only the manuscript prose. No heading, analysis, outline, or note to the author. Respect all established facts; do not resolve future planned story turns early.',
          `AUTHOR DIRECTION:\n${profile.brief || currentBook.metadata.logline || 'Follow the existing book canon.'}`,
        ].join('\n\n');
        const result = await runAITask({
          role: 'coauthor',
          prompt,
          book: currentBook,
          chapter: nextChapter,
          settings: aiSettings,
          forceProvider: proseProvider,
          forceModel: proseProvider === 'gemini' ? aiSettings.geminiModel : undefined,
        });
        if (stopRequested.current) break;
        if (!result.isLiveApi) {
          throw new Error('AI Author could not reach a live writing model. Configure an AI provider in Settings → AI Hub, then resume.');
        }
        const cleanDraft = result.text.split('\n—\n*Offline Studio Note')[0].trim();
        if (!cleanDraft || cleanDraft.startsWith('⚠️')) throw new Error('The writing model did not return a usable chapter draft. No text was saved.');
        const updatedContent = existingWords ? `${nextChapter.content.trimEnd()}\n\n${cleanDraft}` : cleanDraft;
        const totalChapterWords = countWords(updatedContent);
        updateChapter(nextChapter.id, {
          content: updatedContent,
          status: totalChapterWords >= nextChapter.targetWords * 0.72 ? 'first_draft' : 'drafting',
        });
        addAIRun({
          provider: result.providerUsed,
          model: result.modelUsed,
          role: 'coauthor',
          chapterId: nextChapter.id,
          prompt,
          output: cleanDraft,
          applied: true,
        });
        addProgress(`Saved ${countWords(cleanDraft).toLocaleString()} new words to Chapter ${nextChapter.number}.`);
      }

      if (!stopRequested.current) {
        const finalBook = getLatestBook();
        const next = finalBook.chapters.find((chapter) => chapter.synopsis.trim() && countWords(chapter.content) < Math.max(250, chapter.targetWords * 0.72));
        const total = finalBook.chapters.reduce((sum, chapter) => sum + countWords(chapter.content), 0);
        setReport(next
          ? `Pass complete. ${next.title} is next in the authoring queue. ${planMode ? 'The outline is in the binder; ' : ''}${total.toLocaleString()} manuscript words are now on the page.`
          : total >= finalBook.targetTotalWords
            ? `The manuscript has reached its ${finalBook.targetTotalWords.toLocaleString()}-word target. Review the draft and tell AI Author what to revise next.`
            : 'Pass complete. All currently planned chapters are drafted; AI Author will plan the next story arc on the next pass.');
      } else {
        setReport('AI Author paused. Any chapter text already safely saved remains in the manuscript.');
      }
      setLastRunAt(new Date().toISOString());
    } catch (error) {
      setReport(error instanceof Error ? error.message : 'AI Author stopped because an unexpected error occurred.');
    } finally {
      setRunning(false);
    }
  };

  const handleActivate = async () => {
    if (!profile.authorized) {
      setReport('Please authorize chapter planning and drafting before activating AI Author.');
      return;
    }
    updateProfile({ enabled: true });
    await runAuthoringPass();
  };

  const handlePause = () => {
    stopRequested.current = true;
    updateProfile({ enabled: false });
    setReport('Pause requested. AI Author will finish the current request but will not save its output or start another chapter.');
  };

  return (
    <div className="p-5 lg:p-8 max-w-[1440px] mx-auto space-y-6 animate-fade-in">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <SectionEyebrow>Dedicated Autonomous Writing Control Room</SectionEyebrow>
          <h1 className="mt-1 flex items-center gap-3 font-display text-4xl font-semibold text-ink"><Bot className="h-8 w-8 text-accent" /> AI Author</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">Give the author a brief, activate it, and let it develop the outline and write forward from your book’s existing canon. It will pause and tell you when a decision or setup is genuinely required.</p>
        </div>
        <Badge variant={profile.enabled ? 'sage' : 'outline'}><span className={`h-2 w-2 rounded-full ${profile.enabled ? 'bg-sage' : 'bg-ink-muted'}`} />{profile.enabled ? 'AI Author Active' : 'Paused'}</Badge>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 space-y-5">
          <Panel className="p-5 lg:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <SectionEyebrow>Author’s Direction</SectionEyebrow>
                <h2 className="mt-1 font-display text-2xl font-semibold text-ink">Set the creative brief</h2>
                <p className="mt-1 text-xs text-ink-muted">This guides the AI but your manuscript, Cast Bible, Codex, outline, and timeline stay its primary source of truth.</p>
              </div>
              <BookOpen className="h-5 w-5 shrink-0 text-accent" />
            </div>
            <textarea
              rows={5}
              value={profile.brief}
              onChange={(event) => updateProfile({ brief: event.target.value })}
              placeholder="What story should this book become? Add premise, themes, boundaries, intended ending, or anything the AI must not change…"
              className="w-full resize-y rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs text-ink-secondary">
                Chapters to draft per pass
                <select value={profile.chaptersPerPass} onChange={(event) => updateProfile({ chaptersPerPass: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink">
                  <option value={1}>1 chapter (careful)</option>
                  <option value={2}>2 chapters</option>
                  <option value={3}>3 chapters (fast)</option>
                </select>
              </label>
              <div className="rounded-xl border border-line bg-subtle/60 p-3 text-[11px] leading-relaxed text-ink-secondary">
                <div className="flex items-center gap-1.5 font-semibold text-ink"><ShieldCheck className="h-3.5 w-3.5 text-sage" /> Protected by default</div>
                It will never replace existing prose. It may add a plan or continue a chapter that is still below its target, and saves each finished pass to the book.
              </div>
            </div>
            <label className="flex items-start gap-2 rounded-xl border border-line bg-canvas p-3 text-xs leading-relaxed text-ink-secondary">
              <input type="checkbox" checked={profile.authorized} onChange={(event) => updateProfile({ authorized: event.target.checked })} className="mt-0.5 rounded accent-[var(--accent)]" />
              <span>I authorize AI Author to create chapter plans and save new or continuing chapter drafts in this book when I activate it.</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {!profile.enabled ? (
                <Button size="md" variant="primary" onClick={() => void handleActivate()} disabled={running || !profile.authorized}>
                  <Play className="h-4 w-4" /> Activate & Run First Pass
                </Button>
              ) : (
                <>
                  <Button size="md" variant="primary" onClick={() => void runAuthoringPass()} disabled={running}>
                    {running ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    {running ? 'Authoring…' : 'Run Next Pass'}
                  </Button>
                  <Button size="md" variant="outline" onClick={handlePause} disabled={!running}>
                    <Pause className="h-4 w-4" /> Pause
                  </Button>
                  {!running && <button onClick={() => updateProfile({ enabled: false })} className="px-2 py-2 text-xs text-ink-muted hover:text-ink">Deactivate</button>}
                </>
              )}
              <Button size="md" variant="ghost" onClick={() => setActiveNav('settings')}><Settings className="h-4 w-4" /> AI settings</Button>
            </div>
          </Panel>

          {localRequirements.length > 0 && (
            <Panel className="border-brass/40 bg-brass-soft/25 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink"><CircleAlert className="h-4 w-4 text-brass" /> What AI Author needs from you</div>
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-ink-secondary">{localRequirements.map((item) => <li key={item}>{item}</li>)}</ul>
            </Panel>
          )}
          {requiredInput.length > 0 && (
            <Panel className="border-brass/40 bg-brass-soft/25 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink"><CircleAlert className="h-4 w-4 text-brass" /> Author decision needed</div>
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-ink-secondary">{requiredInput.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
              <p className="mt-2 text-[11px] text-ink-muted">Answer in Author’s Direction, then run the next pass. The AI will use its own judgment for non-blocking details.</p>
            </Panel>
          )}
        </div>

        <div className="xl:col-span-5 space-y-5">
          <Panel className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div><SectionEyebrow>Book State</SectionEyebrow><h2 className="mt-1 font-display text-xl font-semibold text-ink">Authoring queue</h2></div>
              <Target className="h-5 w-5 text-accent" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-canvas p-3"><div className="text-[10px] uppercase tracking-wide text-ink-muted">Words</div><div className="mt-1 text-lg font-semibold text-ink">{totalWords.toLocaleString()}</div><div className="text-[10px] text-ink-muted">of {book.targetTotalWords.toLocaleString()}</div></div>
              <div className="rounded-xl bg-canvas p-3"><div className="text-[10px] uppercase tracking-wide text-ink-muted">Planned</div><div className="mt-1 text-lg font-semibold text-ink">{plannedCount}</div><div className="text-[10px] text-ink-muted">chapters</div></div>
              <div className="rounded-xl bg-canvas p-3"><div className="text-[10px] uppercase tracking-wide text-ink-muted">Drafted</div><div className="mt-1 text-lg font-semibold text-ink">{draftedCount}</div><div className="text-[10px] text-ink-muted">of ~{targetChapterCount}</div></div>
            </div>
            <div className="space-y-2">
              {book.chapters.slice(0, 8).map((chapter) => {
                const words = countWords(chapter.content);
                const done = words >= Math.max(250, chapter.targetWords * 0.72);
                return <div key={chapter.id} className="flex items-center gap-2 text-xs"><CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${done ? 'text-sage' : chapter.synopsis ? 'text-brass' : 'text-ink-muted'}`} /><span className="min-w-0 flex-1 truncate text-ink-secondary">Ch. {chapter.number}: {chapter.title}</span><span className="text-[10px] text-ink-muted">{done ? 'Drafted' : chapter.synopsis ? `${words} words` : 'Needs outline'}</span></div>;
              })}
              {book.chapters.length > 8 && <div className="text-[10px] text-ink-muted">+ {book.chapters.length - 8} more chapters</div>}
              {!book.chapters.length && <p className="text-xs text-ink-muted">The first authoring pass will plan chapters from your brief.</p>}
            </div>
            <Button variant="outline" size="sm" onClick={() => setActiveNav('manuscript')} className="w-full justify-center"><ArrowRight className="h-3.5 w-3.5" /> Open Manuscript Binder</Button>
          </Panel>

          <Panel className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2"><SectionEyebrow>Latest Author Report</SectionEyebrow>{lastRunAt && <span className="text-[10px] text-ink-muted">{new Date(lastRunAt).toLocaleString()}</span>}</div>
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">{report || 'Activate AI Author to receive a book assessment, plan missing story work, and draft the next chapters.'}</p>
            {progress.length > 0 && <div className="space-y-1.5 border-t border-line pt-3">{progress.map((item, index) => <div key={`${index}-${item}`} className="flex items-start gap-2 text-[11px] text-ink-muted"><span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-accent shrink-0" />{item}</div>)}</div>}
          </Panel>

          <Panel className="bg-subtle/50 p-4 text-[11px] leading-relaxed text-ink-muted">
            <strong className="text-ink">How autonomy works:</strong> Gemini plans and develops the outline; your selected Co-Author provider drafts prose. It runs only when you start a pass while this app is open. Pause stops future saves; finished chapters are saved automatically. Your existing prose is never overwritten.
          </Panel>
        </div>
      </div>
    </div>
  );
};
