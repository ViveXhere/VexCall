import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, X } from 'lucide-react';
import type { Translations } from '../lib/i18n';

interface MicTestModalProps {
  open: boolean;
  onClose: () => void;
  t: Translations;
}

export function MicTestModal({ open, onClose, t }: MicTestModalProps) {
  const [testing, setTesting] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopTest = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (ctxRef.current) {
      ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    setTesting(false);
    setLevel(0);
  };

  useEffect(() => {
    if (!open) {
      stopTest();
      setError(null);
    }
    return () => {
      stopTest();
    };
  }, [open]);

  if (!open) return null;

  const startTest = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      setTesting(true);

      const loop = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          sum += data[i];
        }
        setLevel(Math.min(1, sum / (data.length * 120)));
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch {
      setError(t.micBlocked);
      stopTest();
    }
  };

  const bars = 18;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="mic-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="mic-modal-title" className="text-lg font-semibold text-slate-900">
              {t.micTestTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{t.micTestDesc}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 bg-[#F7F8FA] p-5">
          <div className="flex h-16 items-end justify-center gap-1.5" aria-hidden="true">
            {Array.from({ length: bars }).map((_, idx) => {
              const centerDist = Math.abs(idx - (bars - 1) / 2) / (bars / 2);
              const barFactor = Math.max(0.25, 1 - centerDist * 0.65);
              const active = testing && level * barFactor > 0.08 + idx * 0.005;
              const heightPct = testing
                ? Math.max(16, Math.min(100, Math.round(level * barFactor * 120 + (idx % 3) * 8)))
                : 14;
              return (
                <div
                  key={idx}
                  className={`w-2 rounded-full transition-transform duration-75 ${
                    active ? 'bg-[#0F766E]' : 'bg-slate-300'
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              );
            })}
          </div>
          <p className="mt-4 text-center text-xs text-slate-600">
            {error ? error : testing ? t.micWorking : t.micTestDesc}
          </p>
        </div>

        <div className="mt-5 flex items-center gap-3">
          {!testing ? (
            <button
              type="button"
              onClick={startTest}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0D625B]"
            >
              <Mic className="h-4 w-4" />
              <span>{t.startMicTest}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopTest}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800"
            >
              <MicOff className="h-4 w-4" />
              <span>{t.stopMicTest}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}
