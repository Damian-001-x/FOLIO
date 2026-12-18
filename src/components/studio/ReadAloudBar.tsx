import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, Square, SkipBack, SkipForward, Volume2, X } from 'lucide-react';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { splitIntoSentences } from '../../lib/text/advancedTools';

export const ReadAloudBar: React.FC = () => {
  const open = useStudioToolsStore((s) => s.readAloudOpen);
  const text = useStudioToolsStore((s) => s.readAloudText);
  const label = useStudioToolsStore((s) => s.readAloudLabel);
  const close = useStudioToolsStore((s) => s.closeReadAloud);

  const sentences = useMemo(() => splitIntoSentences(text), [text]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1.0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceUri, setVoiceUri] = useState('');
  const playingRef = useRef(false);

  const hasTTS = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!hasTTS) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en') || v.default);
      setVoices(list.length ? list : window.speechSynthesis.getVoices().slice(0, 12));
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [hasTTS]);

  useEffect(() => {
    setIndex(0);
    setPlaying(false);
    playingRef.current = false;
    if (hasTTS) window.speechSynthesis.cancel();
  }, [text, open, hasTTS]);

  const speakAt = (idx: number) => {
    if (!hasTTS || idx < 0 || idx >= sentences.length) {
      setPlaying(false);
      playingRef.current = false;
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(sentences[idx]);
    utter.rate = rate;
    const chosen = voices.find((v) => v.voiceURI === voiceUri);
    if (chosen) utter.voice = chosen;
    utter.onend = () => {
      if (playingRef.current && idx + 1 < sentences.length) {
        setIndex(idx + 1);
        speakAt(idx + 1);
      } else {
        setPlaying(false);
        playingRef.current = false;
      }
    };
    utter.onerror = () => {
      setPlaying(false);
      playingRef.current = false;
    };
    setIndex(idx);
    window.speechSynthesis.speak(utter);
  };

  const togglePlay = () => {
    if (!hasTTS || sentences.length === 0) return;
    if (playing) {
      playingRef.current = false;
      setPlaying(false);
      window.speechSynthesis.cancel();
    } else {
      playingRef.current = true;
      setPlaying(true);
      speakAt(index);
    }
  };

  const stop = () => {
    playingRef.current = false;
    setPlaying(false);
    setIndex(0);
    if (hasTTS) window.speechSynthesis.cancel();
  };

  const jump = (delta: number) => {
    const next = Math.max(0, Math.min(sentences.length - 1, index + delta));
    setIndex(next);
    if (playing) speakAt(next);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.2 }}
          className="no-print fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,760px)] rounded-2xl bg-surface/95 backdrop-blur border border-line-strong shadow-sheet p-3.5"
        >
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <Volume2 className="w-4 h-4 text-accent shrink-0" />
              <span className="text-xs font-semibold text-ink truncate">Read-Aloud Proofreader · {label}</span>
              <span className="text-[10px] font-mono text-ink-muted shrink-0">
                {sentences.length ? `${index + 1} / ${sentences.length}` : 'No text'}
              </span>
            </div>
            <button
              onClick={() => {
                stop();
                close();
              }}
              className="text-ink-muted hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!hasTTS ? (
            <div className="text-xs text-danger py-2">Speech synthesis is not supported in this browser.</div>
          ) : (
            <>
              <div className="px-3 py-2 rounded-xl bg-accent-soft/60 border border-accent/20 text-xs font-serif text-ink leading-relaxed mb-2.5 max-h-20 overflow-y-auto">
                {sentences[index] || 'Open a chapter or select text to begin reading aloud.'}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button onClick={() => jump(-1)} className="p-1.5 rounded-lg border border-line hover:bg-subtle text-ink-secondary" title="Previous sentence">
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={togglePlay}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-accent-ink hover:bg-accent-hover text-xs font-semibold"
                  >
                    {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {playing ? 'Pause' : 'Read'}
                  </button>
                  <button onClick={stop} className="p-1.5 rounded-lg border border-line hover:bg-subtle text-ink-secondary" title="Stop">
                    <Square className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => jump(1)} className="p-1.5 rounded-lg border border-line hover:bg-subtle text-ink-secondary" title="Next sentence">
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-ink-muted font-mono">
                    {rate.toFixed(2)}×
                    <input
                      type="range"
                      min={0.75}
                      max={1.8}
                      step={0.05}
                      value={rate}
                      onChange={(e) => setRate(Number(e.target.value))}
                      className="w-20 accent-[var(--accent)]"
                    />
                  </label>
                  {voices.length > 0 && (
                    <select
                      value={voiceUri}
                      onChange={(e) => setVoiceUri(e.target.value)}
                      className="max-w-[180px] px-2 py-1 rounded-lg bg-canvas border border-line text-[11px] text-ink"
                    >
                      <option value="">Default System Voice</option>
                      {voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
