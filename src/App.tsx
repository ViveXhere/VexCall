import { Component, useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Language, ParticipantRole, RoomMeta, SavedRoomEntry } from './types';
import { COPY } from './lib/i18n';
import {
  getClientId,
  getSavedDisplayName,
  getSavedLanguage,
  getSavedRooms,
  removeSavedRoom,
  saveDisplayName,
  saveLanguage,
  slugifyRoomInput,
  upsertSavedRoom,
} from './lib/storage';
import { LobbyView } from './components/LobbyView';
import { RoomView } from './components/RoomView';
import { ShareModal } from './components/ShareModal';
import { MicTestModal } from './components/MicTestModal';

interface ActiveRoomState {
  roomId: string;
  role: ParticipantRole;
  title?: string;
  greeting?: string;
}

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] p-6">
          <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <h1 className="text-lg font-semibold text-slate-900">Something went wrong</h1>
            <p className="mt-2 text-sm text-slate-600">
              Please reload the page to reconnect to DirectLine.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#0F766E] px-4 text-sm font-medium text-white"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function getInitialRoomFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('room') || '';
  return slugifyRoomInput(raw);
}

export default function App() {
  const [clientId] = useState<string>(() => getClientId());
  const [lang, setLang] = useState<Language>(() => getSavedLanguage());
  const [displayName, setDisplayName] = useState<string>(() => getSavedDisplayName());
  const [savedRooms, setSavedRooms] = useState<SavedRoomEntry[]>(() => getSavedRooms());
  const [activeRoom, setActiveRoom] = useState<ActiveRoomState | null>(null);
  const [pendingUrlRoom, setPendingUrlRoom] = useState<string>(() => getInitialRoomFromUrl());
  const [pendingNameInput, setPendingNameInput] = useState<string>(() => getSavedDisplayName());
  const [shareModal, setShareModal] = useState<{ open: boolean; title: string; url: string }>({
    open: false,
    title: '',
    url: '',
  });
  const [micTestOpen, setMicTestOpen] = useState(false);

  const t = COPY[lang];

  // Auto-enter saved room from URL if user already has a display name
  useEffect(() => {
    if (!pendingUrlRoom) return;
    const saved = getSavedRooms().find((r) => r.id === pendingUrlRoom);
    const savedName = getSavedDisplayName();
    if (saved && savedName) {
      setActiveRoom({
        roomId: pendingUrlRoom,
        role: saved.role,
        title: saved.title,
      });
      setPendingUrlRoom('');
    }
  }, [pendingUrlRoom]);

  const handleToggleLang = useCallback(() => {
    setLang((prev) => {
      const next: Language = prev === 'en' ? 'hi' : 'en';
      saveLanguage(next);
      return next;
    });
  }, []);

  const handleOpenRoom = useCallback(
    ({
      roomId,
      role,
      displayName: chosenName,
      title,
      greeting,
    }: {
      roomId: string;
      role: ParticipantRole;
      displayName: string;
      title?: string;
      greeting?: string;
    }) => {
      const cleanName = chosenName.trim() || (role === 'host' ? t.roleHost : t.roleGuest);
      setDisplayName(cleanName);
      saveDisplayName(cleanName);
      setPendingUrlRoom('');
      setActiveRoom({ roomId, role, title, greeting });
      setSavedRooms(upsertSavedRoom(roomId, title || roomId, role));

      const url = new URL(window.location.href);
      url.searchParams.set('room', roomId);
      window.history.replaceState({}, '', url.toString());
    },
    [t.roleGuest, t.roleHost]
  );

  const handleBackToLobby = useCallback(() => {
    setActiveRoom(null);
    setPendingUrlRoom('');
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.pathname + url.search);
  }, []);

  const handleRoomMeta = useCallback(
    (meta: RoomMeta) => {
      setSavedRooms((prev) => {
        const existing = prev.find((r) => r.id === meta.id);
        const role: ParticipantRole = existing?.role || activeRoom?.role || 'guest';
        return upsertSavedRoom(meta.id, meta.title, role);
      });
    },
    [activeRoom?.role]
  );

  const handleRemoveSaved = useCallback((id: string) => {
    setSavedRooms(removeSavedRoom(id));
  }, []);

  const handleUpdateDisplayName = useCallback((nextName: string) => {
    setDisplayName(nextName);
    saveDisplayName(nextName);
  }, []);

  const handleJoinPendingRoom = (e: FormEvent) => {
    e.preventDefault();
    if (!pendingUrlRoom) return;
    handleOpenRoom({
      roomId: pendingUrlRoom,
      role: 'guest',
      displayName: pendingNameInput.trim() || t.roleGuest,
    });
  };

  return (
    <ErrorBoundary>
      {activeRoom ? (
        <RoomView
          roomId={activeRoom.roomId}
          clientId={clientId}
          displayName={displayName || t.roleGuest}
          role={activeRoom.role}
          initialTitle={activeRoom.title}
          initialGreeting={activeRoom.greeting}
          lang={lang}
          t={t}
          onToggleLang={handleToggleLang}
          onBack={handleBackToLobby}
          onOpenShare={(title, url) => setShareModal({ open: true, title, url })}
          onOpenMicTest={() => setMicTestOpen(true)}
          onRoomMeta={handleRoomMeta}
          onUpdateDisplayName={handleUpdateDisplayName}
        />
      ) : pendingUrlRoom ? (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F8FA] p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <span className="text-base font-bold text-slate-900">{t.brand}</span>
              <button
                type="button"
                onClick={handleToggleLang}
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                {t.switchLang}
              </button>
            </div>
            <h1 className="mt-5 text-xl font-bold tracking-tight text-slate-900">
              {t.joinRoomBtn}
            </h1>
            <p className="mt-1.5 font-mono text-xs text-[#0F766E]">{pendingUrlRoom}</p>
            <p className="mt-3 text-sm text-slate-600">{t.noSimNote}</p>

            <form onSubmit={handleJoinPendingRoom} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="guest-join-name"
                  className="mb-1.5 block text-sm font-medium text-slate-800"
                >
                  {t.displayNameLabel}
                </label>
                <input
                  id="guest-join-name"
                  type="text"
                  maxLength={40}
                  autoFocus
                  value={pendingNameInput}
                  onChange={(e) => setPendingNameInput(e.target.value)}
                  placeholder={t.displayNamePlaceholder}
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0D625B]"
              >
                <span>{t.joinRoomBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleBackToLobby}
                className="inline-flex min-h-[40px] w-full items-center justify-center text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                {t.backLobby}
              </button>
            </form>
          </div>
        </div>
      ) : (
        <LobbyView
          t={t}
          lang={lang}
          onToggleLang={handleToggleLang}
          defaultName={displayName}
          savedRooms={savedRooms}
          onOpenRoom={handleOpenRoom}
          onRemoveSaved={handleRemoveSaved}
          onOpenMicTest={() => setMicTestOpen(true)}
        />
      )}

      <ShareModal
        open={shareModal.open}
        onClose={() => setShareModal((prev) => ({ ...prev, open: false }))}
        roomTitle={shareModal.title}
        roomUrl={shareModal.url}
        t={t}
      />

      <MicTestModal open={micTestOpen} onClose={() => setMicTestOpen(false)} t={t} />
    </ErrorBoundary>
  );
}
