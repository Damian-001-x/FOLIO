import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, RotateCcw, Volume2, VolumeX, Timer, Headphones, X, Sparkles } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { countWords } from '../../data/seedData';
import { ambientEngine, SOUNDSCAPES, SoundscapeId } from '../../lib/audio/ambientEngine';

const PRESETS = [15, 25, 45, 60];

export const FocusDock: React.FC = () => {
  const open = useStudioToolsStore((s) => s.focusDockOpen);
  const setOpen = useStudioToolsStore((s) => s.setFocusDockOpen);
  const book = useActiveBook();
  const editorPrefs = useAppStore((s) => s.editorPrefs);
  const updateEditorPrefs = useAppStore((s) => s.updateEditorPrefs);
  const pushToast = useAppStore((s) => s.pushToast);

  const [minutes, setMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [soundscape, setSoundscape] = useState<SoundscapeId>('off');
  const [volume, setVolume] = useState(0.35);
  const [muted, setMuted] = useState(false);

  const totalBookWords = useMemo(
    () => book.chapters.reduce((acc, c) => acc + countWords(c.content || ''), 0),
    [book.chapters]
  );

  const startWordsRef = useRef(totalBookWords);
  const elapsedRef = useRef(0);

  // Stop audio on full unmount
  useEffect(() => () => ambientEngine.stop(), []);

  useEffect(() => {
    ambientEngine.setVolume(muted ? 0 : volume);
  }, [volume, muted]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      elapsedRef.current += 1;
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setRunning(false);
          ambientEngine.playChime();
          const gained = Math.max(0, totalBookWords - startWordsRef.current);
          if (gained > 0) {
            updateEditorPrefs({ wordsWrittenToday: editorPrefs.wordsWrittenToday + gained });
          }
          pushToast(
            gained > 0
              ? `Sprint complete! +${gained.toLocaleString()} words logged to your daily goal.`
              : 'Sprint complete! Great focus session.',
            'success'
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, totalBookWords, editorPrefs.wordsWrittenToday, updateEditorPrefs, pushToast]);

  const handleToggleRun = () => {
    if (!running && secondsLeft === minutes * 60) {
      startWordsRef.current = totalBookWords;
      elapsedRef.current = 0;
    }
    if (!running && secondsLeft === 0) {
      setSecondsLeft(minutes * 60);
      startWordsRef.current = totalBookWords;
      elapsedRef.current = 0;
    }
    setRunning((r) => !r);
  };

  const handlePreset = (m: number) => {
    setRunning(false);
    setMinutes(m);
    setSecondsLeft(m * 60);
    elapsedRef.current = 0;
    startWordsRef.current = totalBookWords;
  };

  const handleReset = () => {
    setRunning(false);
    setSecondsLeft(minutes * 60);
    elapsedRef.current = 0;
    startWordsRef.current = totalBookWords;
  };

  const handleSound = (id: SoundscapeId) => {
    if (soundscape === id) {
      ambientEngine.stop();
      setSoundscape('off');
    } else {
      ambientEngine.setVolume(muted ? 0 : volume);
      ambientEngine.play(id);
      setSoundscape(id);
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const progress = 1 - secondsLeft / Math.max(1, minutes * 60);
  const sprintWords = running || elapsedRef.current > 0 ? Math.max(0, totalBookWords - startWordsRef.current) : 0;
  const elapsedMin = Math.max(0.1, elapsedRef.current / 60);
  const liveWpm = elapsedRef.current >= 10 ? Math.round(sprintWords / elapsedMin) : 0;
  const radius = 34;
  const circ = 2 * Math.PI * radius;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ duration: 0.2 }}
          className="no-print fixed bottom-20 right-5 z-50 w-[330px] rounded-2xl bg-surface/95 backdrop-blur border border-line-strong shadow-sheet overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-elevated/80">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-accent" />
              <span className="text-xs font-semibold text-ink">Focus Sprint &amp; Soundscapes</span>
            </div>
            <button onClick={() => setOpen(false)} className="text-ink-muted hover:text-ink" title="Hide dock (audio & timer keep running)">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-4">
            {/* Timer ring */}
            <div className="flex items-center gap-4">
              <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r={radius} fill="none" stroke="currentColor" strokeWidth="5" className="text-subtle" />
                  <circle
                    cx="40"
                    cy="40"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={circ * (1 - progress)}
                    className="text-accent transition-all duration-500"
                  />
                </svg>
                <span className="absolute font-mono text-sm font-bold text-ink tabular-nums">{mm}:{ss}</span>
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex gap-1">
                  {PRESETS.map((m) => (
                    <button
                      key={m}
                      onClick={() => handlePreset(m)}
                      className={`px-2 py-0.5 rounded-lg text-[10.5px] font-mono border transition-colors ${
                        minutes === m ? 'bg-accent-soft border-accent/40 text-accent font-semibold' : 'border-line text-ink-muted hover:bg-subtle'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleToggleRun}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-accent-ink hover:bg-accent-hover text-xs font-semibold transition-colors"
                  >
                    {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {running ? 'Pause' : secondsLeft === 0 ? 'Restart' : 'Start'}
                  </button>
                  <button
                    onClick={handleReset}
                    className="p-1.5 rounded-xl border border-line hover:bg-subtle text-ink-secondary"
                    title="Reset timer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-ink-muted font-mono">
                  <span className="flex items-center gap-1 text-sage font-semibold">
                    <Sparkles className="w-3 h-3" /> +{sprintWords} w
                  </span>
                  <span>{liveWpm > 0 ? `${liveWpm} WPM` : 'Live pace ready'}</span>
                </div>
              </div>
            </div>

            {/* Ambient Soundscapes */}
            <div className="pt-3 border-t border-line space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                  <Headphones className="w-3 h-3" /> Offline Soundscapes
                </span>
                <button
                  onClick={() => setMuted((m) => !m)}
                  className="text-ink-secondary hover:text-ink"
                  title={muted ? 'Unmute' : 'Mute'}
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SOUNDSCAPES.map((sc) => {
                  const active = soundscape === sc.id;
                  return (
                    <button
                      key={sc.id}
                      onClick={() => handleSound(sc.id)}
                      className={`text-left px-2.5 py-2 rounded-xl border transition-all ${
                        active
                          ? 'bg-accent-soft border-accent/40 text-accent shadow-sm'
                          : 'bg-canvas/70 border-line hover:border-line-strong text-ink'
                      }`}
                    >
                      <div className="text-[11px] font-semibold leading-tight flex items-center justify-between">
                        {sc.label}
                        {active && <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />}
                      </div>
                      <div className="text-[9.5px] text-ink-muted truncate mt-0.5">{sc.desc}</div>
                    </button>
                  );
                })}
                <button
                  onClick={() => handleSound('off')}
                  className={`text-left px-2.5 py-2 rounded-xl border transition-all ${
                    soundscape === 'off' ? 'bg-subtle border-line-strong text-ink' : 'bg-canvas/70 border-line hover:bg-subtle text-ink-muted'
                  }`}
                >
                  <div className="text-[11px] font-semibold leading-tight">Silence</div>
                  <div className="text-[9.5px] text-ink-muted mt-0.5">Turn audio off</div>
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  setMuted(false);
                  setVolume(Number(e.target.value));
                }}
                className="w-full accent-[var(--accent)]"
                aria-label="Soundscape volume"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
