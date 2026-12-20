import React, { useEffect, useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Feather,
  Users,
  CheckCircle2,
  MessageSquareText,
  Sparkles,
  SpellCheck,
  ArrowUpRight,
  Clock,
  BookOpen,
  Activity,
  AlertTriangle,
  ArrowRight,
  CircleCheck,
  Flame,
  Timer,
  Play,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { STUDIO_ASSETS } from '../../data/embeddedAssets';
import { BookJacketPreview } from '../studio/BookJacketPreview';
import { countWords, getCharacterDisplayName, SEED_BOOK_ID, STAGE_COLOR_MAP, STAGE_LABEL_MAP } from '../../data/seedData';
import { runProofreadAudit } from '../../lib/nlp/proofreadEngine';
import { analyzeProjectHealth } from '../../lib/health/projectHealth';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';

function localDayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const DashboardView: React.FC = () => {
  const book = useActiveBook();
  const books = useAppStore((s) => s.books);
  const activeChapterId = useAppStore((s) => s.activeChapterId);
  const writingActivity = useAppStore((s) => s.writingActivity);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const selectChapter = useAppStore((s) => s.selectChapter);
  const selectCharacter = useAppStore((s) => s.selectCharacter);
  const editorPrefs = useAppStore((s) => s.editorPrefs);
  const ignoredIds = useAppStore((s) => s.ignoredProofIssueIds);
  const openCompanion = useStudioToolsStore((s) => s.openCompanion);
  const writingSprint = useStudioToolsStore((s) => s.writingSprint);
  const startWritingSprint = useStudioToolsStore((s) => s.startWritingSprint);
  const pauseWritingSprint = useStudioToolsStore((s) => s.pauseWritingSprint);
  const resumeWritingSprint = useStudioToolsStore((s) => s.resumeWritingSprint);
  const completeWritingSprint = useStudioToolsStore((s) => s.completeWritingSprint);
  const clearWritingSprint = useStudioToolsStore((s) => s.clearWritingSprint);
  const toggleFocusMode = useAppStore((s) => s.toggleFocusMode);
  const [sprintMinutes, setSprintMinutes] = useState(25);
  const [sprintTargetWords, setSprintTargetWords] = useState(300);
  const [clockNow, setClockNow] = useState(Date.now());

  const isStarterSample = book.id === SEED_BOOK_ID;
  const totalWords = useMemo(() => isStarterSample ? 0 : book.chapters.reduce((acc, c) => acc + countWords(c.content), 0), [book.chapters, isStarterSample]);
  const wordPct = Math.min(100, Math.round((totalWords / Math.max(1, book.targetTotalWords)) * 100));
  const personalBooks = useMemo(() => books.filter((project) => project.id !== SEED_BOOK_ID), [books]);
  const todayActivity = writingActivity[localDayKey()] || { wordsAdded: 0, wordsRemoved: 0, edits: 0 };
  const dailyWordsAdded = todayActivity.wordsAdded;
  const dailyPct = Math.min(100, Math.round((dailyWordsAdded / Math.max(1, editorPrefs.dailyWordGoal)) * 100));
  const weeklyActivity = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - index), 12);
      const key = localDayKey(date);
      const entry = writingActivity[key];
      return {
        date: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        words: entry?.wordsAdded || 0,
        removed: entry?.wordsRemoved || 0,
        goal: editorPrefs.dailyWordGoal,
        edits: entry?.edits || 0,
      };
    });
  }, [writingActivity, editorPrefs.dailyWordGoal]);
  const weeklyWordsAdded = weeklyActivity.reduce((total, day) => total + day.words, 0);
  const writingStreak = useMemo(() => {
    const wroteOn = (date: Date) => {
      const activity = writingActivity[localDayKey(date)];
      return Boolean(activity && (activity.wordsAdded > 0 || activity.edits > 0));
    };
    const today = new Date();
    const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    if (!wroteOn(cursor)) cursor.setDate(cursor.getDate() - 1);
    let current = 0;
    while (current < 90 && wroteOn(cursor)) {
      current += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    let best = 0;
    let run = 0;
    for (let offset = 89; offset >= 0; offset -= 1) {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset, 12);
      run = wroteOn(day) ? run + 1 : 0;
      best = Math.max(best, run);
    }
    return { current, best };
  }, [writingActivity]);
  const healthFindings = useMemo(
    () => isStarterSample ? [] : analyzeProjectHealth(book),
    [book, isStarterSample]
  );
  const workspaceWords = useMemo(() => personalBooks.reduce((total, project) => total + project.chapters.reduce((sum, chapter) => sum + countWords(chapter.content), 0), 0), [personalBooks]);
  const openComments = isStarterSample ? 0 : book.comments.filter((c) => c.status === 'open').length;
  const pendingSuggestions = isStarterSample ? 0 : book.suggestions.filter((s) => s.status === 'pending').length;
  const doneChecklist = isStarterSample ? 0 : book.metadata.checklist.filter((i) => i.done).length;
  const checklistTotal = isStarterSample ? 0 : book.metadata.checklist.length;
  const checklistPct = checklistTotal ? Math.round((doneChecklist / checklistTotal) * 100) : 0;
  const proofIssues = useMemo(
    () => isStarterSample ? [] : runProofreadAudit(book.chapters, book.codex, 'US', ignoredIds),
    [book.chapters, book.codex, ignoredIds, isStarterSample]
  );

  const activeChapter = isStarterSample ? undefined : book.chapters.find((chapter) => chapter.id === activeChapterId) || book.chapters[0];
  const readingMins = Math.max(1, Math.round(totalWords / 238));
  const remainingSprintSeconds = writingSprint
    ? writingSprint.status === 'running'
      ? Math.max(0, writingSprint.durationSeconds - Math.floor((clockNow - writingSprint.startedAt) / 1000))
      : Math.max(0, writingSprint.pausedSecondsRemaining || 0)
    : 0;
  const sprintWordsAdded = writingSprint?.bookId === book.id
    ? Math.max(0, totalWords - writingSprint.startingWords)
    : null;

  useEffect(() => {
    if (!writingSprint || writingSprint.status !== 'running') return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setClockNow(now);
      if (writingSprint.durationSeconds - Math.floor((now - writingSprint.startedAt) / 1000) <= 0) {
        completeWritingSprint();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [writingSprint, completeWritingSprint]);

  return (
    <div className="p-5 lg:p-8 max-w-[1440px] mx-auto space-y-6 animate-fade-in">
      {/* Editorial Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-line bg-surface shadow-editorial">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-8 p-6 lg:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <Badge variant="accent">{book.metadata.seriesName || 'Standalone Edition'}</Badge>
                <Badge variant="brass">{book.genre}</Badge>
                <Badge variant="outline">Target Pub: {book.metadata.pubDate}</Badge>
                {book.id === SEED_BOOK_ID && <Badge variant="brass">Starter sample project</Badge>}
              </div>
              <h2 className="font-display text-4xl lg:text-5xl font-semibold tracking-tight text-ink leading-[1.05]">
                {book.title}
              </h2>
              <p className="font-serif italic text-base lg:text-lg text-ink-secondary mt-2 max-w-2xl">
                {book.subtitle}
              </p>
              <p className="text-xs text-ink-muted mt-3 max-w-xl leading-relaxed line-clamp-2">
                {book.metadata.logline || 'Open the Manuscript Studio to continue shaping your draft, characters, and publishing plan.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  if (isStarterSample) setActiveNav('portfolio');
                  else {
                    if (activeChapter) selectChapter(activeChapter.id);
                    setActiveNav('manuscript');
                  }
                }}
              >
                {isStarterSample ? <BookOpen className="w-4 h-4" /> : <Feather className="w-4 h-4" />}
                {isStarterSample ? 'Create Your First Book' : 'Continue Writing'}
              </Button>
              <Button variant="outline" size="lg" onClick={() => setActiveNav('portfolio')}>
                <BookOpen className="w-4 h-4" /> Edit Portfolio
              </Button>
              <Button variant="ghost" size="lg" onClick={() => openCompanion({ mode: 'muse' })}>
                <Sparkles className="w-4 h-4" /> Ask Muse
              </Button>
            </div>
          </div>

          <div className="lg:col-span-4 relative min-h-[220px] lg:min-h-full bg-subtle flex items-center justify-center p-6 overflow-hidden">
            <img
              src={book.metadata.coverUrl || STUDIO_ASSETS.cover}
              alt={`${book.title} Cover`}
              className="absolute inset-0 w-full h-full object-cover opacity-20 blur-xl scale-110"
            />
            <div className="relative z-10 w-36 sm:w-40 animate-float-slow cursor-pointer" onClick={() => setActiveNav('portfolio')} title="Open Book Portfolio Customizer">
              <BookJacketPreview book={book} />
            </div>
          </div>
        </div>
      </div>

      {/* Live analytics source-of-truth summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
        <div><SectionEyebrow>Live analytics · this workspace</SectionEyebrow><p className="text-[11px] text-ink-muted mt-1">{book.id === SEED_BOOK_ID ? 'Starter sample content is provided for preview. Writing activity below only counts real edits made now; create or import your own project for personal totals.' : 'Project totals come from saved manuscripts. Writing activity is captured from real editor changes; imported text is excluded.'}</p></div>
        <div className="flex items-center gap-2 shrink-0"><Badge variant="outline">{personalBooks.length} {personalBooks.length === 1 ? 'project' : 'projects'}</Badge><Badge variant="accent">{workspaceWords.toLocaleString()} words across workspace</Badge></div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Panel className="tactile-card animate-card-reveal p-5">
          <SectionEyebrow>Manuscript Draft</SectionEyebrow>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className="font-display text-3xl font-semibold text-ink tabular-nums">
              {isStarterSample ? '—' : totalWords.toLocaleString()}
            </div>
            <span className="text-xs font-medium text-accent tabular-nums">{isStarterSample ? '—' : `${wordPct}%`}</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-subtle overflow-hidden">
            <div className="h-full bg-accent rounded-full transition-all" style={{ width: isStarterSample ? '0%' : `${Math.max(4, wordPct)}%` }} />
          </div>
          <div className="text-[11px] text-ink-muted mt-2 flex items-center gap-1">
            <Clock className="w-3 h-3" /> {isStarterSample ? 'No personal manuscript yet · create or import a book' : `${book.chapters.length} chapters · ~${readingMins} min read`}
          </div>
        </Panel>

        <Panel className="tactile-card animate-card-reveal p-5" style={{ animationDelay: '60ms' } as any}>
          <SectionEyebrow>Daily Writing Goal</SectionEyebrow>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className="font-display text-3xl font-semibold text-ink tabular-nums">
              {dailyWordsAdded.toLocaleString()}
            </div>
            <span className="text-xs font-medium text-sage tabular-nums">{dailyPct}%</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-subtle overflow-hidden">
            <div className="h-full bg-sage rounded-full transition-all" style={{ width: `${Math.max(4, dailyPct)}%` }} />
          </div>
          <div className="text-[11px] text-ink-muted mt-2 flex items-center justify-between gap-2">
            <span>Goal: {editorPrefs.dailyWordGoal.toLocaleString()} words / day</span>
            <span className="tabular-nums">{todayActivity.edits} edits · −{todayActivity.wordsRemoved.toLocaleString()}</span>
          </div>
        </Panel>

        <Panel className="tactile-card animate-card-reveal p-5 cursor-pointer" style={{ animationDelay: '120ms' } as any}>
          <button className="w-full text-left" onClick={() => setActiveNav('team')}>
            <SectionEyebrow>Editorial Queue</SectionEyebrow>
            <div className="mt-2 flex items-baseline justify-between">
              <div className="font-display text-3xl font-semibold text-ink tabular-nums">
                {isStarterSample ? '—' : openComments + pendingSuggestions}
              </div>
              <MessageSquareText className="w-4 h-4 text-brass" />
            </div>
            <div className="text-[11px] text-ink-muted mt-3">
              {isStarterSample ? 'No personal review threads yet' : `${openComments} open comments · ${pendingSuggestions} tracked edits`}
            </div>
            <div className="text-[11px] text-accent font-medium mt-1 flex items-center gap-1">
              {proofIssues.length} style/proof alerts <ArrowUpRight className="w-3 h-3" />
            </div>
          </button>
        </Panel>

        <Panel className="tactile-card animate-card-reveal p-5" style={{ animationDelay: '180ms' } as any}>
          <button className="w-full text-left" onClick={() => setActiveNav('publishing')}>
            <SectionEyebrow>Launch Readiness</SectionEyebrow>
            <div className="mt-2 flex items-baseline justify-between">
              <div className="font-display text-3xl font-semibold text-ink tabular-nums">{isStarterSample ? '—' : `${checklistPct}%`}</div>
              <CheckCircle2 className="w-4 h-4 text-sage" />
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-subtle overflow-hidden">
              <div className="h-full bg-brass rounded-full transition-all" style={{ width: `${checklistPct}%` }} />
            </div>
            <div className="text-[11px] text-ink-muted mt-2">
              {isStarterSample ? 'No personal publishing checklist yet' : `${doneChecklist} of ${checklistTotal} publishing gates cleared`}
            </div>
          </button>
        </Panel>
      </div>

      {/* A lightweight in-memory sprint timer; no prose is modified by starting or ending a sprint. */}
      <Panel className="p-5 lg:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="min-w-0">
            <SectionEyebrow>Write in focused intervals</SectionEyebrow>
            <h3 className="mt-1 flex items-center gap-2 font-display text-2xl font-semibold text-ink"><Timer className="w-5 h-5 text-accent" /> Writing Sprint</h3>
            <p className="mt-1 text-[11px] text-ink-muted">A private timer for this browser session. Your manuscript stays yours; sprint mode never edits text.</p>
            {writingSprint?.status === 'complete' && (
              <p className="mt-2 text-xs font-medium text-sage">Sprint complete · {sprintWordsAdded ?? '—'} words added to this project.</p>
            )}
          </div>

          {writingSprint && writingSprint.status !== 'complete' ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 lg:gap-6">
              <div className="min-w-[112px] text-center">
                <div className="font-mono text-4xl font-semibold tabular-nums tracking-tight text-ink" aria-live="polite">
                  {String(Math.floor(remainingSprintSeconds / 60)).padStart(2, '0')}:{String(remainingSprintSeconds % 60).padStart(2, '0')}
                </div>
                <div className="text-[10px] uppercase tracking-widest text-ink-muted">{writingSprint.status === 'paused' ? 'Paused' : 'Remaining'}</div>
              </div>
              <div className="min-w-[145px]">
                <div className="flex justify-between text-[10px] text-ink-muted"><span>Word target</span><span>{sprintWordsAdded ?? '—'} / {writingSprint.wordTarget}</span></div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-sage transition-all" style={{ width: `${Math.min(100, ((sprintWordsAdded || 0) / Math.max(1, writingSprint.wordTarget)) * 100)}%` }} /></div>
                <div className="mt-1 text-[10px] text-ink-muted">{writingSprint.bookId === book.id ? 'Active project' : 'Started in another project'}</div>
              </div>
              <div className="flex items-center gap-2">
                {writingSprint.status === 'paused' ? (
                  <Button size="sm" variant="primary" onClick={() => { setClockNow(Date.now()); resumeWritingSprint(); }}><Play className="w-3.5 h-3.5" /> Resume</Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => pauseWritingSprint(remainingSprintSeconds)}><Pause className="w-3.5 h-3.5" /> Pause</Button>
                )}
                <Button size="sm" variant="ghost" onClick={clearWritingSprint}>End</Button>
                <Button size="sm" variant="outline" onClick={() => { setActiveNav('manuscript'); if (!useAppStore.getState().focusMode) toggleFocusMode(); }}>Focus mode</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-[10px] font-medium text-ink-muted">Duration
                <select value={sprintMinutes} onChange={(event) => setSprintMinutes(Number(event.target.value))} className="mt-1 block rounded-lg border border-line bg-surface px-2.5 py-2 text-xs text-ink outline-none focus:border-accent">
                  {[15, 25, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
                </select>
              </label>
              <label className="text-[10px] font-medium text-ink-muted">Word target
                <select value={sprintTargetWords} onChange={(event) => setSprintTargetWords(Number(event.target.value))} className="mt-1 block rounded-lg border border-line bg-surface px-2.5 py-2 text-xs text-ink outline-none focus:border-accent">
                  {[200, 300, 500, 750].map((words) => <option key={words} value={words}>{words} words</option>)}
                </select>
              </label>
              <Button size="sm" variant="primary" disabled={isStarterSample} onClick={() => {
                setClockNow(Date.now());
                startWritingSprint({ bookId: book.id, durationSeconds: sprintMinutes * 60, startingWords: totalWords, wordTarget: sprintTargetWords });
              }}><Play className="w-3.5 h-3.5" /> Start sprint</Button>
              {isStarterSample && <span className="max-w-[170px] text-[10px] text-ink-muted">Choose or create your own project to track its word target.</span>}
              {writingSprint?.status === 'complete' && <Button size="sm" variant="ghost" onClick={clearWritingSprint}><RotateCcw className="w-3.5 h-3.5" /> Clear result</Button>}
            </div>
          )}
        </div>
      </Panel>

      {/* Main Analytics + Cast Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Writing Velocity Chart */}
        <Panel className="xl:col-span-7 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <SectionEyebrow>Live Workspace Activity</SectionEyebrow>
              <h3 className="font-display text-2xl font-semibold text-ink">Words Added (Last 7 Days)</h3>
              <p className="text-[11px] text-ink-muted mt-1">Tracked from actual chapter and scene edits · imports excluded</p>
            </div>
            <Badge variant="sage">Avg {Math.round(weeklyWordsAdded / 7).toLocaleString()} / day</Badge>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklyActivity} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="velocityGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 12,
                    fontSize: 12,
                    color: 'var(--text-primary)',
                  }}
                />
                <Area type="monotone" dataKey="words" stroke="var(--accent)" strokeWidth={2.2} fill="url(#velocityGrad)" />
                <Area type="monotone" dataKey="goal" stroke="var(--brass)" strokeWidth={1.5} strokeDasharray="4 4" fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 text-[10px] text-ink-muted flex flex-wrap items-center justify-between gap-2">
            <span>{weeklyWordsAdded ? `${weeklyWordsAdded.toLocaleString()} words added this week` : 'No editor changes recorded in the last 7 days yet.'}</span>
            <span className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-brass"><Flame className="w-3 h-3" /> {writingStreak.current}-day streak · 90d best {writingStreak.best}</span>
              <span>{weeklyActivity.reduce((sum, day) => sum + day.edits, 0)} saved edits</span>
            </span>
          </div>
        </Panel>

        {/* Character Cast Strip */}
        <Panel className="xl:col-span-5 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <SectionEyebrow>Visual Cast Bible</SectionEyebrow>
                <h3 className="font-display text-2xl font-semibold text-ink">Featured Characters</h3>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setActiveNav('characters')}>
                View all <ArrowUpRight className="w-3.5 h-3.5" />
              </Button>
            </div>
            <div className="grid grid-cols-5 gap-2.5">
              {!isStarterSample && book.characters.slice(0, 5).map((char) => (
                <button
                  key={char.id}
                  onClick={() => {
                    selectCharacter(char.id);
                    setActiveNav('characters');
                  }}
                  className="group text-left"
                >
                  <div className="aspect-[3/4] rounded-xl overflow-hidden border border-line bg-subtle relative shadow-sm">
                    {char.portraitUrl ? (
                      <img
                        src={char.portraitUrl}
                        alt={char.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-display text-xl text-ink-muted">
                        {char.name[0]}
                      </div>
                    )}
                  </div>
                  <div className="mt-1.5 text-[11px] font-medium text-ink truncate group-hover:text-accent">
                    {getCharacterDisplayName(char.name)}
                  </div>
                  <div className="text-[9.5px] text-ink-muted capitalize truncate">{char.role}</div>
                </button>
              ))}
              {isStarterSample && <div className="col-span-5 min-h-[100px] rounded-xl border border-dashed border-line flex items-center justify-center text-center px-4 text-[11px] text-ink-muted">Personal cast analytics appear when you create or import your own project.</div>}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-line grid grid-cols-3 gap-2">
            <button onClick={() => setActiveNav('proofread')} className="flex items-center gap-2 p-2.5 rounded-xl bg-subtle/70 hover:bg-subtle transition-colors text-left">
              <SpellCheck className="w-4 h-4 text-brass shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-ink">Proofread</div>
                <div className="text-[10px] text-ink-muted truncate">{proofIssues.length} flags</div>
              </div>
            </button>
            <button onClick={() => setActiveNav('ai-studio')} className="flex items-center gap-2 p-2.5 rounded-xl bg-subtle/70 hover:bg-subtle transition-colors text-left">
              <Sparkles className="w-4 h-4 text-accent shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-ink">AI Suite</div>
                <div className="text-[10px] text-ink-muted truncate">7 personas</div>
              </div>
            </button>
            <button onClick={() => setActiveNav('architect')} className="flex items-center gap-2 p-2.5 rounded-xl bg-subtle/70 hover:bg-subtle transition-colors text-left">
              <BookOpen className="w-4 h-4 text-sage shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-ink">Beats</div>
                <div className="text-[10px] text-ink-muted truncate">
                  {isStarterSample ? '—' : `${book.storyBeats.filter((b) => b.completed).length}/${book.storyBeats.length} done`}
                </div>
              </div>
            </button>
          </div>
        </Panel>
      </div>

      {/* Read-only structural audit: point authors to links and metadata worth reviewing. */}
      <Panel className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <SectionEyebrow>Read-only · no canon changes</SectionEyebrow>
            <h3 className="mt-1 flex items-center gap-2 font-display text-2xl font-semibold text-ink">
              <Activity className="w-5 h-5 text-accent" /> Project Health
            </h3>
            <p className="mt-1 text-[11px] text-ink-muted">Checks manuscript links and planning metadata. Every suggestion is yours to review.</p>
          </div>
          {!isStarterSample && healthFindings.length > 0 && (
            <Badge variant={healthFindings.some((finding) => finding.severity === 'attention') ? 'brass' : 'outline'}>
              {healthFindings.filter((finding) => finding.severity === 'attention').length} attention · {healthFindings.length} total
            </Badge>
          )}
        </div>
        {isStarterSample ? (
          <div className="rounded-xl border border-dashed border-line p-5 text-center">
            <p className="text-sm font-medium text-ink">Health checks are ready for your own project</p>
            <p className="mt-1 text-xs text-ink-muted">Starter sample data is excluded so the audit reflects your story, not demo content.</p>
            <Button className="mt-3" variant="outline" size="sm" onClick={() => setActiveNav('portfolio')}>Open your portfolio</Button>
          </div>
        ) : healthFindings.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-sage/25 bg-sage/5 p-4">
            <CircleCheck className="w-5 h-5 shrink-0 text-sage" />
            <div><p className="text-sm font-medium text-ink">No structural issues found</p><p className="text-[11px] text-ink-muted">Your chapter, cast, Codex, and timeline links look consistent.</p></div>
          </div>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line">
            {healthFindings.slice(0, 5).map((finding) => (
              <button
                key={finding.id}
                type="button"
                onClick={() => {
                  if (finding.chapterId) selectChapter(finding.chapterId);
                  setActiveNav(finding.destination);
                }}
                className="flex w-full items-start gap-3 p-3.5 text-left transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-subtle/70"
              >
                <span className={`mt-0.5 rounded-lg p-1.5 ${finding.severity === 'attention' ? 'bg-brass/10 text-brass' : 'bg-subtle text-ink-muted'}`}>
                  {finding.severity === 'attention' ? <AlertTriangle className="w-3.5 h-3.5" /> : <CircleCheck className="w-3.5 h-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-ink">{finding.title}</span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-muted">{finding.detail}</span>
                </span>
                <ArrowRight className="mt-1 w-3.5 h-3.5 shrink-0 text-ink-muted" />
              </button>
            ))}
            {healthFindings.length > 5 && <div className="px-3.5 py-2 text-[10px] text-ink-muted">Showing 5 of {healthFindings.length} findings · highest-priority items first</div>}
          </div>
        )}
      </Panel>

      {/* Chapters Status + Upcoming Pipeline */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Panel className="xl:col-span-7 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <SectionEyebrow>Binder Overview</SectionEyebrow>
              <h3 className="font-display text-2xl font-semibold text-ink">Manuscript Chapters</h3>
            </div>
            <Button variant="outline" size="sm" onClick={() => setActiveNav('manuscript')}>Open Studio</Button>
          </div>
          <div className="divide-y divide-line">
            {!isStarterSample && book.chapters.map((ch) => {
              const wc = countWords(ch.content);
              const pct = Math.min(100, Math.round((wc / Math.max(1, ch.targetWords)) * 100));
              const pov = book.characters.find((c) => c.id === ch.povCharacterId);
              return (
                <button
                  key={ch.id}
                  onClick={() => {
                    selectChapter(ch.id);
                    setActiveNav('manuscript');
                  }}
                  className="w-full py-3 flex items-center justify-between gap-4 hover:bg-subtle/50 -mx-2 px-2 rounded-lg transition-colors text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-ink-muted">0{ch.number}</span>
                      <span className="text-sm font-semibold text-ink truncate">{ch.title}</span>
                      <span
                        className="text-[10px] px-2 py-0.5 rounded-full text-white font-medium shrink-0"
                        style={{ backgroundColor: STAGE_COLOR_MAP[ch.status] }}
                      >
                        {STAGE_LABEL_MAP[ch.status]}
                      </span>
                    </div>
                    <div className="text-[11px] text-ink-muted mt-0.5 flex items-center gap-2 truncate">
                      <span>{pov ? `POV: ${pov.name.split(' ')[0]}` : 'Unassigned POV'}</span>
                      <span>·</span>
                      <span>{ch.timelineLabel}</span>
                    </div>
                  </div>
                  <div className="w-28 shrink-0 text-right">
                    <div className="text-xs font-medium text-ink tabular-nums">
                      {wc.toLocaleString()} <span className="text-ink-muted font-normal">/ {ch.targetWords.toLocaleString()}</span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-subtle overflow-hidden">
                      <div className="h-full bg-accent rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
                    </div>
                  </div>
                </button>
              );
            })}
            {isStarterSample && <p className="py-10 text-center text-xs text-ink-muted">Create or import a project to see live chapter progress here. Starter chapters are excluded.</p>}
          </div>
        </Panel>

        <Panel className="xl:col-span-5 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <SectionEyebrow>Team Activity</SectionEyebrow>
              <h3 className="font-display text-2xl font-semibold text-ink">Active Review Threads</h3>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setActiveNav('team')}>
              Review Queue <ArrowUpRight className="w-3.5 h-3.5" />
            </Button>
          </div>
          <div className="space-y-3">
            {!isStarterSample && book.comments.slice(0, 4).map((cm) => {
              const author = book.team.find((t) => t.id === cm.authorId);
              const ch = book.chapters.find((c) => c.id === cm.chapterId);
              return (
                <div key={cm.id} className="p-3 rounded-xl bg-subtle/60 border border-line">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center shrink-0"
                        style={{ backgroundColor: author?.color || '#9a342d' }}
                      >
                        {author?.initials || 'ED'}
                      </span>
                      <span className="text-xs font-semibold text-ink truncate">{author?.name}</span>
                      <span className="text-[10px] text-ink-muted truncate">· Ch. {ch?.number}</span>
                    </div>
                    <Badge variant={cm.status === 'resolved' ? 'sage' : cm.severity === 'warning' ? 'brass' : 'accent'}>
                      {cm.status === 'resolved' ? 'Resolved' : cm.category}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-secondary leading-relaxed line-clamp-2">{cm.body}</p>
                </div>
              );
            })}
            {isStarterSample && <p className="py-8 text-center text-xs text-ink-muted">No personal review threads yet. Comments from the bundled sample are excluded.</p>}
          </div>
        </Panel>
      </div>
    </div>
  );
};
