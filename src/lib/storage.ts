import type { Language, ParticipantRole, SavedRoomEntry } from '../types';

const KEYS = {
  clientId: 'directline_client_id',
  displayName: 'directline_display_name',
  language: 'directline_language',
  savedRooms: 'directline_saved_rooms',
};

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `dl-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getClientId(): string {
  try {
    const existing = localStorage.getItem(KEYS.clientId);
    if (existing) return existing;
    const id = generateId();
    localStorage.setItem(KEYS.clientId, id);
    return id;
  } catch {
    return generateId();
  }
}

export function getSavedDisplayName(): string {
  try {
    return localStorage.getItem(KEYS.displayName) || '';
  } catch {
    return '';
  }
}

export function saveDisplayName(name: string): void {
  try {
    localStorage.setItem(KEYS.displayName, name.trim().slice(0, 40));
  } catch {
    // ignore storage errors
  }
}

export function getSavedLanguage(): Language {
  try {
    const value = localStorage.getItem(KEYS.language);
    if (value === 'hi' || value === 'en') return value;
    return 'hi';
  } catch {
    return 'hi';
  }
}

export function saveLanguage(lang: Language): void {
  try {
    localStorage.setItem(KEYS.language, lang);
  } catch {
    // ignore storage errors
  }
}

export function getSavedRooms(): SavedRoomEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.savedRooms);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedRoomEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r) => r && typeof r.id === 'string' && typeof r.title === 'string')
      .sort((a, b) => b.lastVisited - a.lastVisited)
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function upsertSavedRoom(id: string, title: string, role: ParticipantRole): SavedRoomEntry[] {
  const existing = getSavedRooms().filter((r) => r.id !== id);
  const next: SavedRoomEntry[] = [
    { id, title: title.trim() || id, role, lastVisited: Date.now() },
    ...existing,
  ].slice(0, 20);
  try {
    localStorage.setItem(KEYS.savedRooms, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function removeSavedRoom(id: string): SavedRoomEntry[] {
  const next = getSavedRooms().filter((r) => r.id !== id);
  try {
    localStorage.setItem(KEYS.savedRooms, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function slugifyRoomInput(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}
