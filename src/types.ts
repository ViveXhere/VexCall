export type Language = 'en' | 'hi';

export type ParticipantRole = 'host' | 'guest';

export interface Participant {
  clientId: string;
  name: string;
  role: ParticipantRole;
  joinedAt: number;
}

export interface RoomMeta {
  id: string;
  title: string;
  greeting: string;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: ParticipantRole;
  text: string;
  timestamp: number;
  replyToId?: string;
  reactions: Record<string, string[]>;
}

export interface SavedRoomEntry {
  id: string;
  title: string;
  role: ParticipantRole;
  lastVisited: number;
}

export type CallStatus =
  | 'idle'
  | 'calling'
  | 'incoming'
  | 'connecting'
  | 'connected';

export interface CallState {
  status: CallStatus;
  callId: string | null;
  peerId: string | null;
  peerName: string;
  isMuted: boolean;
  startedAt: number | null;
  error: string | null;
  localLevel: number;
  remoteLevel: number;
}

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export type TransportMode = 'server' | 'p2p';
