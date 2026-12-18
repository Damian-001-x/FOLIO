import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Play,
  Pause,
  Square,
  SkipForward,
  Volume2,
  Waves,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { BookProject } from '../../../types';
import { useAppStore } from '../../../store/useAppStore';
import { ambientEngine, SOUNDSCAPES, SoundscapeId } from '../../../lib/audio/ambientEngine';
import { analyzeBookPacing, BEAT_TEMPLATES, BeatTemplateId } from '../../../lib/narrative/pacingEngine';
import { buildTableReadScript, CastVoiceSetting } from '../../../lib/narrative/tableReadEngine';
import { Badge, Button, Panel, SectionEyebrow } from '../../ui/Primitives';
import { GlidingTabBar, SquashToggle } from '../../ui/TactileMotion';

export const PacingSeismographPanel: React.FC<{ book: BookProject }> = ({ book }) => {
  const selectChapter = useAppStore((s) => s.selectChapter);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const [template, setTemplate] = useState<BeatTemplateId>('thriller');
  const [granularity, setGranularity] = useState<'chapters' | 'scenes'>('chapters');

  const report = useMemo(() => analyzeBookPacing(book, template), [book, template]);
  const units = granularity === 'chapters' ? report.chapters : report.scenes;

  const chartData = units.map((u) => ({
    name: granularity === 'chapters' ? `Ch. ${u.chapterNumber}` : `Ch.${u.chapterNumber}·${u.sceneTitle.slice(0, 12)}`,
    tension: u.tensionScore,
    target: u.targetTension,
    dialogue: u.dialoguePct,
    sensory: Math.min(100, Math.round(u.sensoryDensity * 12)),
  }));

  const deadZones = report.scenes.flatMap((s) =>
    s.deadZones.map((dz) => ({ ...dz, chapterId: s.chapterId, chapterNumber: s.chapterNumber, sceneTitle: s.sceneTitle })),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionEyebrow>Narrative Pacing Seismograph & Scene Surgery X-Ray</SectionEyebrow>
          <p className="text-xs text-ink-secondary mt-0.5">
            Instant client-side analysis — overlays your manuscript’s tension curve onto a target structural beat profile.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={template}
            onChange={(e) => setTemplate(e.target.value as BeatTemplateId)}
            className="px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
          >
            {(Object.keys(BEAT_TEMPLATES) as BeatTemplateId[]).map((k) => (
              <option key={k} value={k}>{BEAT_TEMPLATES[k].label}</option>
            ))}
          </select>
          <GlidingTabBar
            layoutId="pacing-granularity-pill"
            value={granularity}
            onChange={setGranularity}
            tabs={[
              { id: 'chapters', label: 'Chapters' },
              { id: 'scenes', label: 'Scenes' },
            ]}
            className="flex p-0.5 rounded-lg bg-subtle border border-line text-[11px]"
            buttonClassName="px-2.5 py-1 rounded-md font-medium"
            pillClassName="bg-surface shadow-sm rounded-md"
            activeTextClassName="text-ink"
            inactiveTextClassName="text-ink-secondary hover:text-ink"
          />
        </div>
      </div>

      {/* KPI summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Avg Tension', value: `${report.avgTension}/100`, tone: 'text-accent' },
          { label: 'Dialogue Ratio', value: `${report.avgDialoguePct}%`, tone: 'text-sage' },
          { label: 'Sensory / 100w', value: `${report.avgSensory}`, tone: 'text-ink' },
          { label: 'Reading Grade', value: `Gr. ${report.avgGrade}`, tone: 'text-ink' },
        ].map((k) => (
          <Panel key={k.label} className="p-3.5">
            <div className="text-[10px] uppercase tracking-wider text-ink-muted">{k.label}</div>
            <div className={`font-display text-2xl font-semibold mt-0.5 ${k.tone}`}>{k.value}</div>
          </Panel>
        ))}
      </div>

      {/* Wave Chart */}
      <Panel className="p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-medium text-ink flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-accent" /> {BEAT_TEMPLATES[template].label}
          </div>
          <div className="text-[11px] text-ink-muted">{BEAT_TEMPLATES[template].desc}</div>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(125,112,96,0.18)" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#7d7060' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#7d7060' }} />
              <Tooltip contentStyle={{ backgroundColor: '#faf6ef', borderColor: '#d9d0c1', borderRadius: 12, fontSize: 11 }} />
              <Bar dataKey="dialogue" name="Dialogue %" fill="#2e6a4f" fillOpacity={0.22} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Line type="monotone" dataKey="target" name="Target Beat" stroke="#a87528" strokeDasharray="5 4" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="tension" name="Actual Tension" stroke="#9a342d" strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* Scene Breakdown stacked bars */}
      <div className="space-y-2.5">
        {units.map((u) => (
          <Panel key={u.id} className="p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-xs text-ink-muted">Ch.{u.chapterNumber}</span>
                <span className="text-sm font-medium text-ink truncate">{granularity === 'chapters' ? u.chapterTitle : u.sceneTitle}</span>
                <Badge variant={u.pacingVerdict === 'Dense' ? 'accent' : u.pacingVerdict === 'Brisk' ? 'sage' : 'default'}>
                  {u.pacingVerdict}
                </Badge>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono text-ink-secondary">
                <span>{u.wordCount.toLocaleString()}w</span>
                <span>{u.avgSentenceLength}w/sent</span>
                <span className={u.tensionScore >= u.targetTension - 10 ? 'text-sage' : 'text-accent'}>
                  T:{u.tensionScore} (target {u.targetTension})
                </span>
                <button
                  onClick={() => {
                    selectChapter(u.chapterId);
                    setActiveNav('manuscript');
                  }}
                  className="text-accent hover:underline inline-flex items-center gap-0.5 font-sans"
                >
                  Open <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="h-2.5 rounded-full overflow-hidden flex bg-subtle">
              <div title={`Dialogue ${u.dialoguePct}%`} className="bg-sage h-full" style={{ width: `${u.dialoguePct}%` }} />
              <div title={`Action ${u.actionPct}%`} className="bg-accent h-full" style={{ width: `${u.actionPct}%` }} />
              <div title={`Interiority ${u.interiorityPct}%`} className="bg-[#6c4f9b] h-full" style={{ width: `${u.interiorityPct}%` }} />
              <div title={`Exposition ${u.expositionPct}%`} className="bg-[#cbbda6] h-full" style={{ width: `${u.expositionPct}%` }} />
            </div>
            <div className="flex flex-wrap gap-3 text-[10.5px] text-ink-muted">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sage" /> Dialogue {u.dialoguePct}%</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-accent" /> Action {u.actionPct}%</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#6c4f9b]" /> Interiority {u.interiorityPct}%</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#cbbda6]" /> Exposition {u.expositionPct}%</span>
            </div>
          </Panel>
        ))}
      </div>

      {/* Dead Zones */}
      {deadZones.length > 0 && (
        <Panel className="p-4 space-y-2.5 border-accent/30">
          <div className="flex items-center gap-2 text-xs font-semibold text-accent">
            <AlertTriangle className="w-4 h-4" /> {deadZones.length} Pacing Dead Zone{deadZones.length > 1 ? 's' : ''} Detected
          </div>
          {deadZones.map((dz, i) => (
            <div key={i} className="text-xs bg-subtle/70 border border-line rounded-xl p-3 flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 max-w-2xl">
                <div className="font-medium text-ink">Ch. {dz.chapterNumber} · {dz.sceneTitle} ({dz.wordCount}w) — {dz.reason}</div>
                <p className="font-serif italic text-ink-secondary">“{dz.excerpt}”</p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => { selectChapter(dz.chapterId); setActiveNav('manuscript'); }}>
                Trim Beat
              </Button>
            </div>
          ))}
        </Panel>
      )}
    </div>
  );
};

export const TableReadPanel: React.FC<{ book: BookProject }> = ({ book }) => {
  const activeChapterId = useAppStore((s) => s.activeChapterId);
  const selectChapter = useAppStore((s) => s.selectChapter);
  const pushToast = useAppStore((s) => s.pushToast);

  const chapter = book.chapters.find((c) => c.id === activeChapterId) || book.chapters[0];
  const script = useMemo(() => (chapter ? buildTableReadScript(chapter, book.characters) : null), [chapter, book.characters]);

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [cast, setCast] = useState<Record<string, CastVoiceSetting>>({});
  const [playing, setPlaying] = useState(false);
  const [cueIndex, setCueIndex] = useState(0);
  const [ambientOn, setAmbientOn] = useState(true);
  const [ambientId, setAmbientId] = useState<SoundscapeId>('rain');
  const [ambientVol, setAmbientVol] = useState(0.22);

  const playingRef = useRef(false);
  const cueIdxRef = useRef(0);

  useEffect(() => {
    if (script) {
      setAmbientId(script.suggestedAmbient.id);
      const next: Record<string, CastVoiceSetting> = {};
      script.castDefaults.forEach((d) => { next[d.speakerId] = d; });
      setCast(next);
      setCueIndex(0);
      cueIdxRef.current = 0;
    }
  }, [script?.suggestedAmbient.id, chapter?.id]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.onvoiceschanged = load;
    return () => {
      window.speechSynthesis.cancel();
      ambientEngine.stop();
    };
  }, []);

  const stopAll = () => {
    playingRef.current = false;
    setPlaying(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    ambientEngine.stop();
  };

  const speakCue = (idx: number) => {
    if (!script || !playingRef.current) return;
    if (idx >= script.cues.length) {
      stopAll();
      pushToast('Table read finished.', 'success');
      return;
    }
    cueIdxRef.current = idx;
    setCueIndex(idx);
    const cue = script.cues[idx];
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      pushToast('Browser Speech Synthesis unavailable here; teleprompter stepping enabled.', 'warning');
      stopAll();
      return;
    }
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(cue.text);
    const conf = cast[cue.speakerId];
    utt.pitch = conf?.pitch ?? cue.defaultPitch;
    utt.rate = conf?.rate ?? cue.defaultRate;
    if (conf?.voiceURI) {
      const matched = voices.find((v) => v.voiceURI === conf.voiceURI);
      if (matched) utt.voice = matched;
    }
    utt.onend = () => {
      if (playingRef.current) speakCue(idx + 1);
    };
    utt.onerror = () => {
      if (playingRef.current) stopAll();
    };
    window.speechSynthesis.speak(utt);
  };

  const startPlay = () => {
    if (!script || script.cues.length === 0) return;
    playingRef.current = true;
    setPlaying(true);
    if (ambientOn) {
      ambientEngine.setVolume(ambientVol);
      ambientEngine.play(ambientId);
    }
    speakCue(cueIdxRef.current);
  };

  const skipCue = () => {
    if (!script) return;
    const next = (cueIdxRef.current + 1) % script.cues.length;
    cueIdxRef.current = next;
    setCueIndex(next);
    if (playingRef.current) speakCue(next);
  };

  if (!chapter || !script) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionEyebrow>Multi-Cast Table Read Director</SectionEyebrow>
          <p className="text-xs text-ink-secondary mt-0.5">
            Automatically splits narrator and dialogue into {script.cues.length} dramatic cues with distinct character pitch/pacing and a scene-matched ambient bed.
          </p>
        </div>
        <select
          value={chapter.id}
          onChange={(e) => {
            stopAll();
            selectChapter(e.target.value);
          }}
          className="px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
        >
          {book.chapters.map((c) => (
            <option key={c.id} value={c.id}>Ch. {c.number}: {c.title}</option>
          ))}
        </select>
      </div>

      {/* Transport & Ambient Mixer */}
      <Panel className="p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          {!playing ? (
            <Button variant="primary" size="sm" onClick={startPlay}>
              <Play className="w-3.5 h-3.5" /> Start Table Read
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={stopAll}>
              <Pause className="w-3.5 h-3.5" /> Pause
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={skipCue}><SkipForward className="w-3.5 h-3.5" /> Next Cue</Button>
          <Button variant="ghost" size="sm" onClick={() => { stopAll(); setCueIndex(0); cueIdxRef.current = 0; }}>
            <Square className="w-3.5 h-3.5" /> Reset
          </Button>
          <span className="text-[11px] font-mono text-ink-muted ml-1">
            Cue {cueIndex + 1}/{script.cues.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="inline-flex items-center gap-2 text-ink-secondary">
            <SquashToggle
              size="sm"
              checked={ambientOn}
              onChange={setAmbientOn}
              ariaLabel="Toggle Ambient Bed"
            />
            <Waves className="w-3.5 h-3.5 text-accent" />
            <span>Ambient Bed</span>
          </div>
          <select
            value={ambientId}
            onChange={(e) => {
              const id = e.target.value as SoundscapeId;
              setAmbientId(id);
              if (playing && ambientOn) ambientEngine.play(id);
            }}
            className="px-2 py-1 rounded-lg bg-subtle border border-line text-xs text-ink"
          >
            {SOUNDSCAPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <Volume2 className="w-3.5 h-3.5 text-ink-muted" />
          <input
            type="range"
            min={0}
            max={0.6}
            step={0.02}
            value={ambientVol}
            onChange={(e) => {
              const v = Number(e.target.value);
              setAmbientVol(v);
              ambientEngine.setVolume(v);
            }}
            className="w-20 accent-[#9a342d]"
          />
          <Badge variant="brass">{script.suggestedAmbient.reason}</Badge>
        </div>
      </Panel>

      {/* Cast Mixer */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {Object.values(cast).map((member) => (
          <Panel key={member.speakerId} className="p-3.5 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: member.color }} />
              <span className="text-xs font-semibold text-ink">{member.speakerName}</span>
            </div>
            {voices.length > 0 && (
              <select
                value={member.voiceURI}
                onChange={(e) => setCast((prev) => ({ ...prev, [member.speakerId]: { ...member, voiceURI: e.target.value } }))}
                className="w-full px-2 py-1 rounded-lg bg-subtle border border-line text-[11px] text-ink"
              >
                <option value="">System Default Voice</option>
                {voices.slice(0, 24).map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-2 gap-2 text-[10.5px] text-ink-muted">
              <label className="space-y-0.5">
                <div className="flex justify-between"><span>Pitch</span><span className="font-mono text-ink">{member.pitch.toFixed(2)}</span></div>
                <input
                  type="range" min={0.6} max={1.45} step={0.04} value={member.pitch}
                  onChange={(e) => setCast((prev) => ({ ...prev, [member.speakerId]: { ...member, pitch: Number(e.target.value) } }))}
                  className="w-full accent-[#9a342d]"
                />
              </label>
              <label className="space-y-0.5">
                <div className="flex justify-between"><span>Rate</span><span className="font-mono text-ink">{member.rate.toFixed(2)}</span></div>
                <input
                  type="range" min={0.75} max={1.25} step={0.03} value={member.rate}
                  onChange={(e) => setCast((prev) => ({ ...prev, [member.speakerId]: { ...member, rate: Number(e.target.value) } }))}
                  className="w-full accent-[#9a342d]"
                />
              </label>
            </div>
          </Panel>
        ))}
      </div>

      {/* Teleprompter Script */}
      <Panel className="p-4 max-h-80 overflow-y-auto space-y-2">
        <SectionEyebrow>Script Teleprompter</SectionEyebrow>
        {script.cues.map((cue, idx) => {
          const active = idx === cueIndex;
          return (
            <button
              key={cue.id}
              onClick={() => {
                cueIdxRef.current = idx;
                setCueIndex(idx);
                if (playingRef.current) speakCue(idx);
              }}
              className={`w-full text-left px-3 py-2 rounded-xl border transition-colors ${
                active ? 'bg-accent-soft/55 border-accent/40' : 'bg-transparent border-transparent hover:bg-subtle'
              }`}
            >
              <div className="text-[10px] uppercase tracking-wider font-bold mb-0.5" style={{ color: cue.color }}>
                {cue.speakerName}{cue.isDialogue && cue.speakerName !== 'Dialogue' ? ' · Dialogue' : ''}
              </div>
              <p className={`text-sm font-serif leading-relaxed ${cue.isDialogue ? 'italic text-ink' : 'text-ink-secondary'}`}>
                {cue.isDialogue ? `“${cue.text}”` : cue.text}
              </p>
            </button>
          );
        })}
      </Panel>
    </div>
  );
};
