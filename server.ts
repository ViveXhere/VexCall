import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'rooms.json');

const MAX_MESSAGES_PER_ROOM = 200;
const MAX_ROOMS = 150;
const MAX_NAME_LEN = 40;
const MAX_TITLE_LEN = 60;
const MAX_GREETING_LEN = 240;
const MAX_MSG_LEN = 2000;
const ALLOWED_REACTIONS = new Set(['👍', '❤️', '🙏', '✅', '😂']);

interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: 'host' | 'guest';
  text: string;
  timestamp: number;
  replyToId?: string;
  reactions: Record<string, string[]>;
}

interface RoomRecord {
  id: string;
  title: string;
  greeting: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

interface ConnectedClient {
  ws: WebSocket;
  clientId: string;
  roomId: string;
  name: string;
  role: 'host' | 'guest';
  isAlive: boolean;
  joinedAt: number;
}

const rooms = new Map<string, RoomRecord>();
const roomSockets = new Map<string, Set<ConnectedClient>>();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function sanitizeSlug(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

function clampText(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\r\n/g, '\n').trim().slice(0, max);
}

function loadRoomsFromDisk(): void {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as RoomRecord[];
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (item && typeof item.id === 'string' && Array.isArray(item.messages)) {
        const slug = sanitizeSlug(item.id);
        if (!slug) continue;
        rooms.set(slug, {
          id: slug,
          title: clampText(item.title, MAX_TITLE_LEN) || formatSlugTitle(slug),
          greeting:
            clampText(item.greeting, MAX_GREETING_LEN) ||
            'Send a message or start a browser voice call. No SIM or phone number needed.',
          createdAt: Number(item.createdAt) || Date.now(),
          updatedAt: Number(item.updatedAt) || Date.now(),
          messages: item.messages.slice(-MAX_MESSAGES_PER_ROOM),
        });
      }
    }
  } catch (err) {
    console.warn('Could not load saved rooms:', err);
  }
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const list = Array.from(rooms.values())
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, MAX_ROOMS);
      const tmp = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(list), 'utf-8');
      fs.renameSync(tmp, DATA_FILE);
    } catch (err) {
      console.warn('Could not persist rooms:', err);
    }
  }, 500);
}

function formatSlugTitle(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
    .slice(0, MAX_TITLE_LEN);
}

function getOrCreateRoom(slug: string, title?: string, greeting?: string): RoomRecord {
  const existing = rooms.get(slug);
  if (existing) {
    let changed = false;
    if (title && title.trim() && title.trim() !== existing.title) {
      existing.title = clampText(title, MAX_TITLE_LEN);
      changed = true;
    }
    if (typeof greeting === 'string' && greeting.trim() && greeting.trim() !== existing.greeting) {
      existing.greeting = clampText(greeting, MAX_GREETING_LEN);
      changed = true;
    }
    if (changed) {
      existing.updatedAt = Date.now();
      schedulePersist();
    }
    return existing;
  }

  const now = Date.now();
  const created: RoomRecord = {
    id: slug,
    title: clampText(title, MAX_TITLE_LEN) || formatSlugTitle(slug) || 'DirectLine Desk',
    greeting:
      clampText(greeting, MAX_GREETING_LEN) ||
      'Send a message or start a browser voice call. No SIM or phone number needed.',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };

  if (rooms.size >= MAX_ROOMS) {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;
    for (const [key, value] of rooms.entries()) {
      const hasOnline = (roomSockets.get(key)?.size ?? 0) > 0;
      if (!hasOnline && value.updatedAt < oldestTime) {
        oldestTime = value.updatedAt;
        oldestKey = key;
      }
    }
    if (oldestKey) rooms.delete(oldestKey);
  }

  rooms.set(slug, created);
  schedulePersist();
  return created;
}

function getParticipants(roomId: string) {
  const set = roomSockets.get(roomId);
  if (!set) return [];
  const byClient = new Map<string, { clientId: string; name: string; role: 'host' | 'guest'; joinedAt: number }>();
  for (const client of set) {
    byClient.set(client.clientId, {
      clientId: client.clientId,
      name: client.name,
      role: client.role,
      joinedAt: client.joinedAt,
    });
  }
  return Array.from(byClient.values());
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(roomId: string, payload: unknown, exclude?: ConnectedClient): void {
  const set = roomSockets.get(roomId);
  if (!set) return;
  const serialized = JSON.stringify(payload);
  for (const client of set) {
    if (exclude && client === exclude) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

function sendToClientId(roomId: string, targetClientId: string, payload: unknown): boolean {
  const set = roomSockets.get(roomId);
  if (!set) return false;
  let delivered = false;
  for (const client of set) {
    if (client.clientId === targetClientId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify(payload));
      delivered = true;
    }
  }
  return delivered;
}

function removeClient(client: ConnectedClient): void {
  const set = roomSockets.get(client.roomId);
  if (!set) return;
  set.delete(client);
  if (set.size === 0) {
    roomSockets.delete(client.roomId);
  }
  broadcastRoom(client.roomId, {
    type: 'presence',
    participants: getParticipants(client.roomId),
  });
  broadcastRoom(client.roomId, {
    type: 'peer_left',
    clientId: client.clientId,
  });
}

async function startServer(): Promise<void> {
  loadRoomsFromDisk();

  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms/:slug', (req, res) => {
    const slug = sanitizeSlug(req.params.slug);
    if (!slug || slug.length < 2) {
      res.status(400).json({ error: 'Invalid room link code.' });
      return;
    }
    const room = rooms.get(slug);
    if (!room) {
      res.status(404).json({ exists: false, id: slug });
      return;
    }
    res.json({
      exists: true,
      id: room.id,
      title: room.title,
      greeting: room.greeting,
      onlineCount: getParticipants(room.id).length,
      messageCount: room.messages.length,
      updatedAt: room.updatedAt,
    });
  });

  app.post('/api/rooms', (req, res) => {
    const rawSlug = sanitizeSlug(req.body?.id || req.body?.title);
    if (!rawSlug || rawSlug.length < 2) {
      res.status(400).json({ error: 'Please enter at least 2 letters or numbers for your link.' });
      return;
    }
    const room = getOrCreateRoom(rawSlug, req.body?.title, req.body?.greeting);
    res.json({
      id: room.id,
      title: room.title,
      greeting: room.greeting,
      onlineCount: getParticipants(room.id).length,
      messageCount: room.messages.length,
      updatedAt: room.updatedAt,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const heartbeat = setInterval(() => {
    for (const set of roomSockets.values()) {
      for (const client of set) {
        if (!client.isAlive) {
          client.ws.terminate();
          removeClient(client);
          continue;
        }
        client.isAlive = false;
        client.ws.ping();
      }
    }
  }, 25000);

  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (ws) => {
    let activeClient: ConnectedClient | null = null;

    ws.on('pong', () => {
      if (activeClient) activeClient.isAlive = true;
    });

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'join') {
        const slug = sanitizeSlug(msg.roomId);
        if (!slug || slug.length < 2) {
          sendJson(ws, { type: 'error', message: 'Invalid room code.' });
          return;
        }

        if (activeClient) {
          removeClient(activeClient);
        }

        const room = getOrCreateRoom(
          slug,
          typeof msg.roomTitle === 'string' ? msg.roomTitle : undefined,
          typeof msg.roomGreeting === 'string' ? msg.roomGreeting : undefined
        );

        const clientId = clampText(msg.clientId, 64) || randomUUID();
        const name = clampText(msg.name, MAX_NAME_LEN) || 'Visitor';
        const role: 'host' | 'guest' = msg.role === 'host' ? 'host' : 'guest';

        activeClient = {
          ws,
          clientId,
          roomId: room.id,
          name,
          role,
          isAlive: true,
          joinedAt: Date.now(),
        };

        let set = roomSockets.get(room.id);
        if (!set) {
          set = new Set();
          roomSockets.set(room.id, set);
        }
        set.add(activeClient);

        sendJson(ws, {
          type: 'room_state',
          room: {
            id: room.id,
            title: room.title,
            greeting: room.greeting,
            createdAt: room.createdAt,
            updatedAt: room.updatedAt,
          },
          participants: getParticipants(room.id),
          messages: room.messages,
        });

        broadcastRoom(
          room.id,
          {
            type: 'presence',
            participants: getParticipants(room.id),
          },
          activeClient
        );
        return;
      }

      if (!activeClient) {
        sendJson(ws, { type: 'error', message: 'Join a room first.' });
        return;
      }

      const room = rooms.get(activeClient.roomId);
      if (!room) return;

      if (type === 'rename') {
        const nextName = clampText(msg.name, MAX_NAME_LEN);
        const nextRole: 'host' | 'guest' = msg.role === 'host' ? 'host' : msg.role === 'guest' ? 'guest' : activeClient.role;
        if (nextName) {
          activeClient.name = nextName;
        }
        activeClient.role = nextRole;
        broadcastRoom(room.id, {
          type: 'presence',
          participants: getParticipants(room.id),
        });
        return;
      }

      if (type === 'room_update') {
        const nextTitle = clampText(msg.title, MAX_TITLE_LEN);
        const nextGreeting = clampText(msg.greeting, MAX_GREETING_LEN);
        if (nextTitle) room.title = nextTitle;
        if (nextGreeting) room.greeting = nextGreeting;
        room.updatedAt = Date.now();
        schedulePersist();
        broadcastRoom(room.id, {
          type: 'room_updated',
          room: {
            id: room.id,
            title: room.title,
            greeting: room.greeting,
            createdAt: room.createdAt,
            updatedAt: room.updatedAt,
          },
        });
        return;
      }

      if (type === 'typing') {
        broadcastRoom(
          room.id,
          {
            type: 'typing',
            clientId: activeClient.clientId,
            name: activeClient.name,
            isTyping: Boolean(msg.isTyping),
          },
          activeClient
        );
        return;
      }

      if (type === 'chat') {
        const text = clampText(msg.text, MAX_MSG_LEN);
        if (!text) return;
        const replyToId = typeof msg.replyToId === 'string' ? clampText(msg.replyToId, 64) : undefined;
        const chatMsg: ChatMessage = {
          id: randomUUID(),
          roomId: room.id,
          senderId: activeClient.clientId,
          senderName: activeClient.name,
          senderRole: activeClient.role,
          text,
          timestamp: Date.now(),
          replyToId: replyToId || undefined,
          reactions: {},
        };
        room.messages.push(chatMsg);
        if (room.messages.length > MAX_MESSAGES_PER_ROOM) {
          room.messages = room.messages.slice(-MAX_MESSAGES_PER_ROOM);
        }
        room.updatedAt = Date.now();
        schedulePersist();
        broadcastRoom(room.id, {
          type: 'chat',
          message: chatMsg,
        });
        return;
      }

      if (type === 'react') {
        const messageId = clampText(msg.messageId, 64);
        const emoji = typeof msg.emoji === 'string' ? msg.emoji : '';
        if (!messageId || !ALLOWED_REACTIONS.has(emoji)) return;
        const target = room.messages.find((m) => m.id === messageId);
        if (!target) return;
        const current = new Set(target.reactions[emoji] || []);
        if (current.has(activeClient.clientId)) {
          current.delete(activeClient.clientId);
        } else {
          current.add(activeClient.clientId);
        }
        if (current.size === 0) {
          delete target.reactions[emoji];
        } else {
          target.reactions[emoji] = Array.from(current);
        }
        room.updatedAt = Date.now();
        schedulePersist();
        broadcastRoom(room.id, {
          type: 'reaction_updated',
          messageId: target.id,
          reactions: target.reactions,
        });
        return;
      }

      if (type === 'clear_chat') {
        room.messages = [];
        room.updatedAt = Date.now();
        schedulePersist();
        broadcastRoom(room.id, { type: 'chat_cleared' });
        return;
      }

      // WebRTC Voice Call Signaling
      if (type === 'call_invite') {
        const callId = clampText(msg.callId, 64) || randomUUID();
        const targetId = typeof msg.targetId === 'string' ? clampText(msg.targetId, 64) : '';
        const payload = {
          type: 'call_invite',
          callId,
          fromId: activeClient.clientId,
          fromName: activeClient.name,
          fromRole: activeClient.role,
        };
        if (targetId) {
          sendToClientId(room.id, targetId, payload);
        } else {
          broadcastRoom(room.id, payload, activeClient);
        }
        return;
      }

      if (type === 'call_accept' || type === 'call_decline' || type === 'call_end') {
        const callId = clampText(msg.callId, 64);
        const targetId = typeof msg.targetId === 'string' ? clampText(msg.targetId, 64) : '';
        const payload = {
          type,
          callId,
          fromId: activeClient.clientId,
          fromName: activeClient.name,
          reason: typeof msg.reason === 'string' ? clampText(msg.reason, 80) : undefined,
        };
        if (targetId) {
          sendToClientId(room.id, targetId, payload);
        } else {
          broadcastRoom(room.id, payload, activeClient);
        }
        return;
      }

      if (type === 'webrtc_offer' || type === 'webrtc_answer' || type === 'webrtc_ice') {
        const targetId = typeof msg.targetId === 'string' ? clampText(msg.targetId, 64) : '';
        const callId = clampText(msg.callId, 64);
        if (!targetId) return;
        sendToClientId(room.id, targetId, {
          type,
          callId,
          fromId: activeClient.clientId,
          sdp: msg.sdp,
          candidate: msg.candidate,
        });
      }
    });

    ws.on('close', () => {
      if (activeClient) {
        removeClient(activeClient);
        activeClient = null;
      }
    });

    ws.on('error', () => {
      if (activeClient) {
        removeClient(activeClient);
        activeClient = null;
      }
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`DirectLine server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DirectLine server:', err);
  process.exit(1);
});
