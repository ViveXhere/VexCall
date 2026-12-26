import { useState, type FormEvent } from 'react';
import { ArrowRight, Mic, QrCode, Trash2 } from 'lucide-react';
import type { Language, ParticipantRole, SavedRoomEntry } from '../types';
import type { Translations } from '../lib/i18n';
import { slugifyRoomInput } from '../lib/storage';

interface LobbyViewProps {
  t: Translations;
  lang: Language;
  onToggleLang: () => void;
  defaultName: string;
  savedRooms: SavedRoomEntry[];
  onOpenRoom: (params: {
    roomId: string;
    role: ParticipantRole;
    displayName: string;
    title?: string;
    greeting?: string;
  }) => void;
  onRemoveSaved: (id: string) => void;
  onOpenMicTest: () => void;
}

export function LobbyView({
  t,
  onToggleLang,
  defaultName,
  savedRooms,
  onOpenRoom,
  onRemoveSaved,
  onOpenMicTest,
}: LobbyViewProps) {
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [businessName, setBusinessName] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [displayName, setDisplayName] = useState(defaultName);
  const [greeting, setGreeting] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const computedSlug =
    mode === 'create'
      ? slugifyRoomInput(slugTouched ? customSlug : businessName || customSlug)
      : extractSlugFromInput(joinCode);

  const originPreview =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=`
      : '?room=';

  const focusForm = () => {
    const el = document.getElementById('lobby-room-form');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const firstInput = el.querySelector('input');
      if (firstInput) firstInput.focus();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!computedSlug || computedSlug.length < 2) {
      setFormError(t.invalidCode);
      return;
    }
    const finalName = displayName.trim() || (mode === 'create' ? t.roleHost : t.roleGuest);
    onOpenRoom({
      roomId: computedSlug,
      role: mode === 'create' ? 'host' : 'guest',
      displayName: finalName,
      title: mode === 'create' ? businessName.trim() || undefined : undefined,
      greeting: mode === 'create' ? greeting.trim() || undefined : undefined,
    });
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A]">
      {/* 3-zone top bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="./"
            className="whitespace-nowrap shrink-0 text-lg font-bold tracking-tight text-slate-900"
          >
            {t.brand}
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a
              href="#how-it-works"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              {t.navHow}
            </a>
            <a
              href="#saved-links"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              {t.navSaved}
            </a>
            <button
              type="button"
              onClick={onOpenMicTest}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              {t.navMicTest}
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              {t.switchLang}
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 md:hidden whitespace-nowrap shrink-0"
            >
              {t.switchLang}
            </button>
            <button
              type="button"
              onClick={focusForm}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0D625B] whitespace-nowrap shrink-0"
            >
              {t.startLinkBtn}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        {/* Hero Split */}
        <section className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <h1 className="max-w-xl text-balance text-4xl font-bold leading-[1.12] tracking-tight text-slate-900 sm:text-5xl">
              {t.heroTitle}
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg">
              {t.heroSubtitle}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-slate-600">
              <span className="inline-flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[#0F766E]" />
                <span>Printable QR desk</span>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <button
                type="button"
                onClick={onOpenMicTest}
                className="inline-flex items-center gap-2 font-medium text-slate-800 transition-colors hover:text-[#0F766E]"
              >
                <Mic className="h-4 w-4 text-[#0F766E]" />
                <span>{t.navMicTest}</span>
              </button>
            </div>

            <p className="mt-8 max-w-lg border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-500">
              {t.noSimNote}
            </p>
          </div>

          <div className="lg:col-span-6">
            <div
              id="lobby-room-form"
              className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
            >
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('create');
                    setFormError(null);
                  }}
                  className={`min-h-[40px] flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    mode === 'create'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.createTab}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('join');
                    setFormError(null);
                  }}
                  className={`min-h-[40px] flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    mode === 'join'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.joinTab}
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 flex flex-1 flex-col gap-4">
                {mode === 'create' ? (
                  <>
                    <div>
                      <label
                        htmlFor="business-name"
                        className="mb-1.5 block text-sm font-medium text-slate-800"
                      >
                        {t.businessNameLabel}
                      </label>
                      <input
                        id="business-name"
                        type="text"
                        maxLength={60}
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder={t.businessNamePlaceholder}
                        className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="custom-slug"
                        className="mb-1.5 block text-sm font-medium text-slate-800"
                      >
                        {t.linkCodeLabel}
                      </label>
                      <input
                        id="custom-slug"
                        type="text"
                        maxLength={48}
                        value={slugTouched ? customSlug : slugifyRoomInput(businessName)}
                        onChange={(e) => {
                          setSlugTouched(true);
                          setCustomSlug(e.target.value);
                        }}
                        placeholder={t.linkCodePlaceholder}
                        className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="greeting-text"
                        className="mb-1.5 block text-sm font-medium text-slate-800"
                      >
                        {t.greetingLabel}
                      </label>
                      <input
                        id="greeting-text"
                        type="text"
                        maxLength={240}
                        value={greeting}
                        onChange={(e) => setGreeting(e.target.value)}
                        placeholder={t.greetingPlaceholder}
                        className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <label
                      htmlFor="join-code"
                      className="mb-1.5 block text-sm font-medium text-slate-800"
                    >
                      {t.linkCodeLabel}
                    </label>
                    <input
                      id="join-code"
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value)}
                      placeholder={t.linkCodePlaceholder}
                      className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="display-name"
                    className="mb-1.5 block text-sm font-medium text-slate-800"
                  >
                    {t.displayNameLabel}
                  </label>
                  <input
                    id="display-name"
                    type="text"
                    maxLength={40}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={t.displayNamePlaceholder}
                    className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                {computedSlug && (
                  <div className="rounded-lg bg-[#F7F8FA] px-3.5 py-2.5">
                    <p className="text-xs text-slate-500">{t.previewLabel}</p>
                    <p className="mt-0.5 truncate font-mono text-xs font-medium text-[#0F766E]">
                      {originPreview}
                      {computedSlug}
                    </p>
                  </div>
                )}

                {formError && (
                  <p className="text-xs font-medium text-red-600" role="alert">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  className="mt-auto inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0D625B]"
                >
                  <span>{mode === 'create' ? t.openRoomBtn : t.joinRoomBtn}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="mt-20 border-t border-slate-200 pt-14">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">{t.howTitle}</h2>
          <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
            <div className="border-t border-slate-200 pt-5">
              <h3 className="text-base font-semibold text-slate-900">{t.howStep1Title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{t.howStep1Desc}</p>
            </div>
            <div className="border-t border-slate-200 pt-5">
              <h3 className="text-base font-semibold text-slate-900">{t.howStep2Title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{t.howStep2Desc}</p>
            </div>
            <div className="border-t border-slate-200 pt-5">
              <h3 className="text-base font-semibold text-slate-900">{t.howStep3Title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{t.howStep3Desc}</p>
            </div>
          </div>
        </section>

        {/* Saved rooms */}
        <section id="saved-links" className="mt-16 border-t border-slate-200 pt-12">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">{t.savedTitle}</h2>
          {savedRooms.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">{t.savedEmpty}</p>
          ) : (
            <div className="mt-6 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
              {savedRooms.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono">{item.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.role === 'host' ? t.roleHost : t.roleGuest}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenRoom({
                          roomId: item.id,
                          role: item.role,
                          displayName: defaultName || (item.role === 'host' ? t.roleHost : t.roleGuest),
                          title: item.title,
                        })
                      }
                      className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                    >
                      {t.savedOpen}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveSaved(item.id)}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
                      aria-label={t.savedRemove}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span className="font-semibold text-slate-700">{t.brand}</span>
          <span>Browser chat &amp; WebRTC voice calling over internet</span>
        </div>
      </footer>
    </div>
  );
}

function extractSlugFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('room=')) {
    try {
      const url = new URL(trimmed);
      const param = url.searchParams.get('room');
      if (param) return slugifyRoomInput(param);
    } catch {
      const match = trimmed.match(/room=([a-zA-Z0-9-]+)/);
      if (match) return slugifyRoomInput(match[1]);
    }
  }
  return slugifyRoomInput(trimmed);
}
