import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Info,
  Mic,
  Pencil,
  Phone,
  QrCode,
  Reply,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { ChatMessage, Language, ParticipantRole, RoomMeta } from '../types';
import type { Translations } from '../lib/i18n';
import { useDirectLine } from '../hooks/useDirectLine';
import { CallPanel } from './CallPanel';

const REACTION_CHOICES = ['👍', '❤️', '🙏', '✅', '😂'];

interface RoomViewProps {
  roomId: string;
  clientId: string;
  displayName: string;
  role: ParticipantRole;
  initialTitle?: string;
  initialGreeting?: string;
  lang: Language;
  t: Translations;
  onToggleLang: () => void;
  onBack: () => void;
  onOpenShare: (title: string, url: string) => void;
  onOpenMicTest: () => void;
  onRoomMeta: (meta: RoomMeta) => void;
  onUpdateDisplayName: (name: string) => void;
}

function formatMessageTime(ts: number): string {
  const date = new Date(ts);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function RoomView({
  roomId,
  clientId,
  displayName,
  role,
  initialTitle,
  initialGreeting,
  t,
  onToggleLang,
  onBack,
  onOpenShare,
  onOpenMicTest,
  onRoomMeta,
  onUpdateDisplayName,
}: RoomViewProps) {
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [showMobileInfo, setShowMobileInfo] = useState(false);
  const [activeReactMsgId, setActiveReactMsgId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const [editingRoom, setEditingRoom] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editGreeting, setEditGreeting] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(displayName);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    transportMode,
    waitingForHost,
    connection,
    room,
    participants,
    messages,
    typingPeers,
    callState,
    remoteAudioRef,
    sendMessage,
    sendTyping,
    toggleReaction,
    clearChat,
    updateRoomInfo,
    updateProfile,
    startVoiceCall,
    acceptIncomingCall,
    declineIncomingCall,
    endVoiceCall,
    toggleMute,
    dismissCallError,
  } = useDirectLine({
    roomId,
    clientId,
    displayName,
    role,
    initialTitle,
    initialGreeting,
    soundEnabled,
    onRoomMeta,
  });

  const roomTitle = room?.title || initialTitle || roomId;
  const roomGreeting = room?.greeting || initialGreeting || '';
  const roomUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomId)}`
      : `?room=${encodeURIComponent(roomId)}`;

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingPeers]);

  useEffect(() => {
    setNameDraft(displayName);
  }, [displayName]);

  const typingNames = Object.values(typingPeers);
  const others = participants.filter((p) => p.clientId !== clientId);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl);
    } catch {
      const input = document.createElement('input');
      input.value = roomUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleSubmitMessage = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendMessage(draft, replyTo?.id);
    setDraft('');
    setReplyTo(null);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    sendTyping(Boolean(val.trim()));
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      sendTyping(false);
    }, 2000);
  };

  const handleSaveRoomEdit = (e: FormEvent) => {
    e.preventDefault();
    updateRoomInfo(editTitle.trim() || roomTitle, editGreeting.trim() || roomGreeting);
    setEditingRoom(false);
  };

  const handleSaveName = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim().slice(0, 40);
    if (cleaned) {
      onUpdateDisplayName(cleaned);
      updateProfile(cleaned, role);
    }
    setEditingName(false);
  };

  const messageById = new Map(messages.map((m) => [m.id, m]));

  const sidebarContent = (
    <div className="flex h-full flex-col gap-6 overflow-y-auto p-5 chat-scroll">
      <div>
        {editingRoom ? (
          <form onSubmit={handleSaveRoomEdit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t.roomTitleLabel}
              </label>
              <input
                type="text"
                maxLength={60}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t.greetingLabel}
              </label>
              <textarea
                rows={3}
                maxLength={240}
                value={editGreeting}
                onChange={(e) => setEditGreeting(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="inline-flex min-h-[38px] flex-1 items-center justify-center rounded-lg bg-[#0F766E] px-3 text-xs font-medium text-white hover:bg-[#0D625B]"
              >
                {t.saveChanges}
              </button>
              <button
                type="button"
                onClick={() => setEditingRoom(false)}
                className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">{roomTitle}</h2>
              <button
                type="button"
                onClick={() => {
                  setEditTitle(roomTitle);
                  setEditGreeting(roomGreeting);
                  setEditingRoom(true);
                }}
                className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                aria-label={t.editRoom}
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{roomGreeting}</p>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-[#F7F8FA] p-4">
        <div className="flex justify-center rounded-lg bg-white p-3">
          <QRCodeSVG value={roomUrl} size={136} level="M" fgColor="#0F172A" bgColor="#FFFFFF" />
        </div>
        <p className="mt-3 truncate text-center font-mono text-xs text-slate-500">{roomId}</p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedLink ? t.copied : t.copyLink}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenShare(roomTitle, roomUrl)}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            aria-label={t.qrBtn}
          >
            <QrCode className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-500">{t.participantsTitle}</h3>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {participants.length}
          </span>
        </div>

        <ul className="mt-3 space-y-2.5">
          {participants.map((p) => {
            const isSelf = p.clientId === clientId;
            return (
              <li key={p.clientId} className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isSelf ? 'bg-[#0F766E] text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {p.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {p.name}
                      {isSelf && <span className="ml-1.5 text-xs font-normal text-slate-500">({t.youLabel})</span>}
                    </p>
                    <p className="text-xs text-slate-500">
                      {p.role === 'host' ? t.roleHost : t.roleGuest}
                    </p>
                  </div>
                </div>
                {!isSelf && callState.status === 'idle' && (
                  <button
                    type="button"
                    onClick={() => startVoiceCall(p.clientId, p.name)}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0F766E] transition-colors hover:bg-[#F0FDFA]"
                    aria-label={`${t.callBtn} ${p.name}`}
                  >
                    <Phone className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {editingName ? (
          <form onSubmit={handleSaveName} className="mt-4 flex items-center gap-2">
            <input
              type="text"
              maxLength={40}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="min-h-[38px] flex-1 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-900 focus:border-[#0F766E] focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-[38px] rounded-lg bg-slate-900 px-3 text-xs font-medium text-white"
            >
              {t.saveChanges}
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setEditingName(true)}
            className="mt-3 text-xs font-medium text-[#0F766E] transition-colors hover:underline"
          >
            {t.displayNameLabel}: {displayName}
          </button>
        )}
      </div>

      <div className="mt-auto space-y-2 border-t border-slate-200 pt-4">
        <button
          type="button"
          onClick={onOpenMicTest}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          <Mic className="h-3.5 w-3.5" />
          <span>{t.navMicTest}</span>
        </button>

        {confirmClearOpen ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="text-xs text-red-900">{t.confirmClear}</p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  clearChat();
                  setConfirmClearOpen(false);
                }}
                className="min-h-[34px] flex-1 rounded-md bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700"
              >
                {t.clearChat}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="min-h-[34px] rounded-md border border-red-200 bg-white px-2.5 text-xs font-medium text-red-800 hover:bg-red-100"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        ) : (
          messages.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg px-3 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t.clearChat}</span>
            </button>
          )
        )}

        <p className="pt-2 text-[11px] leading-relaxed text-slate-400">
          {transportMode === 'p2p' ? t.p2pNotice : t.noSimNote}
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] flex-col bg-[#F7F8FA] text-[#0F172A]">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Top Bar */}
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">{t.backLobby}</span>
          </button>

          <div className="h-5 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />

          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
              {roomTitle}
            </h1>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="hidden font-mono sm:inline">{roomId}</span>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="tabular-nums whitespace-nowrap">
                {participants.length <= 1
                  ? t.onlyYou
                  : `${participants.length} ${t.online}`}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="hidden min-h-[40px] items-center justify-center rounded-lg px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 sm:inline-flex whitespace-nowrap shrink-0"
          >
            {t.switchLang}
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100"
            aria-label={soundEnabled ? 'Mute notification sounds' : 'Unmute notification sounds'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => onOpenShare(roomTitle, roomUrl)}
            className="hidden min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 sm:inline-flex whitespace-nowrap shrink-0"
          >
            <QrCode className="h-4 w-4" />
            <span>{t.shareBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (callState.status === 'idle') {
                startVoiceCall();
              } else if (callState.status === 'incoming') {
                acceptIncomingCall();
              } else {
                endVoiceCall();
              }
            }}
            className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 ${
              callState.status !== 'idle'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#0F766E] hover:bg-[#0D625B]'
            }`}
          >
            <Phone className="h-4 w-4" />
            <span>
              {callState.status === 'idle'
                ? t.callBtn
                : callState.status === 'incoming'
                ? t.acceptCall
                : t.endCallBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowMobileInfo(true)}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 lg:hidden"
            aria-label="Room info"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Connection notice */}
      {waitingForHost ? (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">
          {t.waitingForHost}
        </div>
      ) : (
        connection === 'reconnecting' && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">
            {t.reconnecting}
          </div>
        )
      )}

      {/* Active call bar / incoming alert / error notice */}
      <CallPanel
        callState={callState}
        onAccept={acceptIncomingCall}
        onDecline={declineIncomingCall}
        onEnd={endVoiceCall}
        onToggleMute={toggleMute}
        onDismissError={dismissCallError}
        t={t}
      />

      {/* Workspace Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden w-80 shrink-0 border-r border-slate-200 bg-white lg:block">
          {sidebarContent}
        </aside>

        {/* Main Chat Column */}
        <main className="flex min-w-0 flex-1 flex-col bg-[#F7F8FA]">
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 chat-scroll">
            <div className="mx-auto flex max-w-3xl flex-col gap-4">
              {messages.length === 0 ? (
                <div className="my-auto rounded-2xl border border-slate-200 bg-white p-8 text-center">
                  <h2 className="text-lg font-semibold text-slate-900">{t.emptyChatTitle}</h2>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
                    {t.emptyChatDesc}
                  </p>
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0D625B]"
                    >
                      {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      <span>{copiedLink ? t.copied : t.copyLink}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenShare(roomTitle, roomUrl)}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
                    >
                      <QrCode className="h-4 w-4" />
                      <span>{t.qrBtn}</span>
                    </button>
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderId === clientId;
                  const replied = msg.replyToId ? messageById.get(msg.replyToId) : undefined;
                  const reactionEntries = Object.entries(msg.reactions || {}).filter(
                    ([, users]) => users.length > 0
                  );

                  return (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div className="mb-1 flex items-center gap-2 px-1 text-[11px] text-slate-500">
                        <span className="font-medium text-slate-700">
                          {isMine ? t.youLabel : msg.senderName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatMessageTime(msg.timestamp)}
                        </span>
                      </div>

                      <div
                        className={`relative max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[72%] ${
                          isMine
                            ? 'rounded-tr-sm bg-[#0F766E] text-white'
                            : 'rounded-tl-sm border border-slate-200 bg-white text-slate-900'
                        }`}
                      >
                        {replied && (
                          <div
                            className={`mb-2 rounded-lg px-2.5 py-1.5 text-xs ${
                              isMine ? 'bg-white/15 text-teal-50' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <p className="font-semibold">{replied.senderName}</p>
                            <p className="truncate">{replied.text}</p>
                          </div>
                        )}

                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      </div>

                      {reactionEntries.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1 px-1">
                          {reactionEntries.map(([emoji, users]) => {
                            const mineReacted = users.includes(clientId);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => toggleReaction(msg.id, emoji)}
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors ${
                                  mineReacted
                                    ? 'border-[#0F766E]/40 bg-[#F0FDFA] text-[#0F766E]'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span>{emoji}</span>
                                <span className="font-mono text-[11px] tabular-nums">
                                  {users.length}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="mt-1 flex items-center gap-1 opacity-75 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={() => setReplyTo(msg)}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded px-2 text-[11px] text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                        >
                          <Reply className="h-3 w-3" />
                          <span>Reply</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg)}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded px-2 text-[11px] text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                        >
                          {copiedMsgId === msg.id ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedMsgId === msg.id ? t.copied : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveReactMsgId((cur) => (cur === msg.id ? null : msg.id))
                          }
                          className="inline-flex min-h-[28px] items-center rounded px-2 text-[11px] text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                        >
                          +
                        </button>
                        {activeReactMsgId === msg.id && (
                          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 shadow-sm">
                            {REACTION_CHOICES.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  toggleReaction(msg.id, emoji);
                                  setActiveReactMsgId(null);
                                }}
                                className="flex h-7 w-7 items-center justify-center rounded hover:bg-slate-100"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {typingNames.length > 0 && (
                <p className="px-1 text-xs text-slate-500">
                  {typingNames.length === 1
                    ? `${typingNames[0]} ${t.typingOne}`
                    : `${typingNames.join(', ')} ${t.typingMany}`}
                </p>
              )}

              <div ref={scrollEndRef} />
            </div>
          </div>

          {/* Composer */}
          <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
            <div className="mx-auto max-w-3xl">
              {messages.length < 2 && (
                <div className="mb-2.5 flex flex-wrap gap-2">
                  {t.quickReplies.map((qr) => (
                    <button
                      key={qr}
                      type="button"
                      onClick={() => sendMessage(qr)}
                      className="min-h-[34px] rounded-lg border border-slate-200 bg-[#F7F8FA] px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-[#0F766E]/40 hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                    >
                      {qr}
                    </button>
                  ))}
                </div>
              )}

              {replyTo && (
                <div className="mb-2 flex items-center justify-between gap-3 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700">
                  <div className="min-w-0 truncate">
                    <span className="font-semibold">
                      {t.replyingTo} {replyTo.senderName}:{' '}
                    </span>
                    <span>{replyTo.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    className="shrink-0 text-slate-500 hover:text-slate-900"
                    aria-label={t.cancel}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmitMessage} className="flex items-end gap-2.5">
                <input
                  type="text"
                  maxLength={2000}
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  placeholder={t.sendPlaceholder}
                  className="min-h-[46px] flex-1 rounded-xl border border-slate-200 bg-[#F7F8FA] px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0D625B] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">{t.sendBtn}</span>
                </button>
              </form>

              {others.length > 0 && callState.status === 'idle' && (
                <p className="mt-2 text-xs text-slate-500 sm:hidden">
                  {others.length} {t.online}
                </p>
              )}
            </div>
          </div>
        </main>
      </div>

      {/* Mobile Info Sheet */}
      {showMobileInfo && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[2px] lg:hidden"
          onClick={() => setShowMobileInfo(false)}
        >
          <div
            className="flex h-full w-full max-w-xs flex-col bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <span className="text-sm font-semibold text-slate-900">{roomTitle}</span>
              <button
                type="button"
                onClick={() => setShowMobileInfo(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label={t.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{sidebarContent}</div>
          </div>
        </div>
      )}
    </div>
  );
}
