import { useEffect, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, X } from 'lucide-react';
import type { CallState } from '../types';
import type { Translations } from '../lib/i18n';

interface CallPanelProps {
  callState: CallState;
  onAccept: () => void;
  onDecline: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onDismissError: () => void;
  t: Translations;
}

function formatDuration(startedAt: number | null, now: number): string {
  if (!startedAt) return '00:00';
  const totalSec = Math.max(0, Math.floor((now - startedAt) / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function CallPanel({
  callState,
  onAccept,
  onDecline,
  onEnd,
  onToggleMute,
  onDismissError,
  t,
}: CallPanelProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (callState.status !== 'connected') return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [callState.status]);

  if (callState.status === 'idle' && callState.error) {
    const message =
      callState.error === 'mic_error'
        ? t.micPermissionError
        : callState.error === 'nobody_online'
        ? t.nobodyToCall
        : callState.error;

    return (
      <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <p>{message}</p>
          <button
            type="button"
            onClick={onDismissError}
            className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-md text-amber-800 transition-colors hover:bg-amber-100"
            aria-label={t.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  if (callState.status === 'idle') return null;

  const statusText =
    callState.status === 'incoming'
      ? t.incomingStatus
      : callState.status === 'calling'
      ? t.callingStatus
      : callState.status === 'connecting'
      ? t.connectingCall
      : t.connectedCall;

  const activeLevel = Math.max(callState.localLevel, callState.remoteLevel);

  return (
    <div className="border-b border-slate-200 bg-[#0F172A] px-4 py-3.5 text-white sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0F766E] text-sm font-semibold text-white">
            {(callState.peerName || 'V').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold text-white">
                {callState.peerName || 'Visitor'}
              </p>
              {callState.status === 'connected' && (
                <span className="font-mono text-xs text-teal-300 tabular-nums">
                  {formatDuration(callState.startedAt, now)}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-2.5 text-xs text-slate-300">
              <span>{statusText}</span>
              {callState.status === 'connected' && (
                <span className="inline-flex h-3 items-end gap-0.5" aria-hidden="true">
                  {[0.35, 0.7, 1, 0.6].map((w, i) => (
                    <span
                      key={i}
                      className="w-1 rounded-full bg-teal-400 transition-transform duration-100"
                      style={{
                        height: `${Math.max(25, Math.min(100, Math.round(activeLevel * w * 130)))}%`,
                      }}
                    />
                  ))}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {callState.status === 'incoming' ? (
            <>
              <button
                type="button"
                onClick={onAccept}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#115E59] whitespace-nowrap shrink-0"
              >
                <Phone className="h-4 w-4" />
                <span>{t.acceptCall}</span>
              </button>
              <button
                type="button"
                onClick={onDecline}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0"
              >
                <PhoneOff className="h-4 w-4" />
                <span>{t.declineCall}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                disabled={callState.status === 'calling'}
                className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                  callState.isMuted
                    ? 'bg-slate-700 text-white hover:bg-slate-600'
                    : 'bg-white/12 text-white hover:bg-white/20'
                }`}
              >
                {callState.isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                <span>{callState.isMuted ? t.unmuteBtn : t.muteBtn}</span>
              </button>
              <button
                type="button"
                onClick={onEnd}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0"
              >
                <PhoneOff className="h-4 w-4" />
                <span>{t.endCallBtn}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
