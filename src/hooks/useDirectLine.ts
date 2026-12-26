import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type {
  CallState,
  ChatMessage,
  ConnectionState,
  Participant,
  ParticipantRole,
  RoomMeta,
  TransportMode,
} from '../types';
import { playEndCallTone, playMessageChime, playRingBurst } from '../lib/sound';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const INITIAL_CALL: CallState = {
  status: 'idle',
  callId: null,
  peerId: null,
  peerName: '',
  isMuted: false,
  startedAt: null,
  error: null,
  localLevel: 0,
  remoteLevel: 0,
};

function isStaticHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host.endsWith('.github.io') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.netlify.app')
  );
}

function p2pHostPeerId(roomId: string): string {
  const safe = roomId.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 48);
  return `dl-v1-${safe}`;
}

function formatSlugTitle(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
    .slice(0, 60);
}

function loadLocalRoomCache(roomId: string): { room: RoomMeta; messages: ChatMessage[] } | null {
  try {
    const raw = localStorage.getItem(`directline_p2p_room_${roomId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { room: RoomMeta; messages: ChatMessage[] };
    if (!parsed?.room || !Array.isArray(parsed.messages)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveLocalRoomCache(room: RoomMeta, messages: ChatMessage[]): void {
  try {
    localStorage.setItem(
      `directline_p2p_room_${room.id}`,
      JSON.stringify({ room, messages: messages.slice(-200) })
    );
  } catch {
    // ignore storage limits
  }
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `dl-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface UseDirectLineOptions {
  roomId: string;
  clientId: string;
  displayName: string;
  role: ParticipantRole;
  initialTitle?: string;
  initialGreeting?: string;
  soundEnabled: boolean;
  onRoomMeta?: (meta: RoomMeta) => void;
}

export function useDirectLine({
  roomId,
  clientId,
  displayName,
  role,
  initialTitle,
  initialGreeting,
  soundEnabled,
  onRoomMeta,
}: UseDirectLineOptions) {
  const [transportMode, setTransportMode] = useState<TransportMode>(() =>
    isStaticHost() ? 'p2p' : 'server'
  );
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [waitingForHost, setWaitingForHost] = useState(false);
  const [room, setRoom] = useState<RoomMeta | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typingPeers, setTypingPeers] = useState<Record<string, string>>({});
  const [callState, setCallState] = useState<CallState>(INITIAL_CALL);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const peerConnsRef = useRef<Map<string, DataConnection>>(new Map());
  const hostConnRef = useRef<DataConnection | null>(null);
  const mediaCallRef = useRef<MediaConnection | null>(null);
  const p2pMetaRef = useRef<{ room: RoomMeta; messages: ChatMessage[] } | null>(null);
  const p2pClientToPeerIdRef = useRef<Map<string, string>>(new Map());
  const p2pRoleRef = useRef<'host' | 'guest'>(role);
  const p2pProfileRef = useRef<{ name: string; role: ParticipantRole }>({
    name: displayName || 'Visitor',
    role,
  });

  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const iceQueueRef = useRef<RTCIceCandidateInit[]>([]);
  const ringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const typingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const levelRafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const localAnalyserRef = useRef<AnalyserNode | null>(null);
  const remoteAnalyserRef = useRef<AnalyserNode | null>(null);
  const callStateRef = useRef<CallState>(INITIAL_CALL);
  const soundEnabledRef = useRef(soundEnabled);
  const onRoomMetaRef = useRef(onRoomMeta);
  const transportModeRef = useRef<TransportMode>(transportMode);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    onRoomMetaRef.current = onRoomMeta;
  }, [onRoomMeta]);

  useEffect(() => {
    transportModeRef.current = transportMode;
  }, [transportMode]);

  useEffect(() => {
    p2pProfileRef.current = { name: displayName || 'Visitor', role };
  }, [displayName, role]);

  const stopRing = useCallback(() => {
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
  }, []);

  const startRing = useCallback(() => {
    stopRing();
    if (soundEnabledRef.current) {
      playRingBurst();
      ringIntervalRef.current = setInterval(() => {
        if (soundEnabledRef.current) {
          playRingBurst();
        }
      }, 2200);
    }
  }, [stopRing]);

  const stopAudioMeters = useCallback(() => {
    if (levelRafRef.current !== null) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    localAnalyserRef.current = null;
    remoteAnalyserRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const ensureAudioMeterLoop = useCallback(() => {
    if (levelRafRef.current !== null) return;
    const localBuf = new Uint8Array(64);
    const remoteBuf = new Uint8Array(64);

    const calcLevel = (analyser: AnalyserNode | null, buf: Uint8Array<ArrayBuffer>): number => {
      if (!analyser) return 0;
      analyser.getByteFrequencyData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i += 1) {
        sum += buf[i];
      }
      return Math.min(1, sum / (buf.length * 140));
    };

    let lastUpdate = 0;
    const tick = (now: number) => {
      if (now - lastUpdate > 70) {
        lastUpdate = now;
        const localLevel = calcLevel(localAnalyserRef.current, localBuf);
        const remoteLevel = calcLevel(remoteAnalyserRef.current, remoteBuf);
        setCallState((prev) =>
          prev.status === 'idle' ? prev : { ...prev, localLevel, remoteLevel }
        );
      }
      levelRafRef.current = requestAnimationFrame(tick);
    };
    levelRafRef.current = requestAnimationFrame(tick);
  }, []);

  const attachLocalMeter = useCallback(
    (stream: MediaStream) => {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        localAnalyserRef.current = analyser;
        ensureAudioMeterLoop();
      } catch {
        // ignore Web Audio meter failures
      }
    },
    [ensureAudioMeterLoop]
  );

  const attachRemoteMeter = useCallback(
    (stream: MediaStream) => {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        remoteAnalyserRef.current = analyser;
        ensureAudioMeterLoop();
      } catch {
        // ignore
      }
    },
    [ensureAudioMeterLoop]
  );

  const cleanupPeerCall = useCallback(
    (errorMessage: string | null = null, playTone = false) => {
      stopRing();
      stopAudioMeters();
      iceQueueRef.current = [];

      if (mediaCallRef.current) {
        try {
          mediaCallRef.current.close();
        } catch {
          // ignore
        }
        mediaCallRef.current = null;
      }

      if (pcRef.current) {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
        pcRef.current = null;
      }

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          track.stop();
        }
        localStreamRef.current = null;
      }

      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = null;
      }

      if (playTone && soundEnabledRef.current) {
        playEndCallTone();
      }

      setCallState({
        ...INITIAL_CALL,
        error: errorMessage,
      });
    },
    [stopAudioMeters, stopRing]
  );

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const flushIceQueue = useCallback(async (pc: RTCPeerConnection) => {
    const queued = iceQueueRef.current;
    iceQueueRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore late/duplicate candidates
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    async (targetId: string, callId: string): Promise<RTCPeerConnection> => {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      localStreamRef.current = stream;
      attachLocalMeter(stream);

      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;

      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'webrtc_ice',
            targetId,
            callId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (remoteStream) {
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
            remoteAudioRef.current.play().catch(() => {});
          }
          attachRemoteMeter(remoteStream);
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          stopRing();
          setCallState((prev) => ({
            ...prev,
            status: 'connected',
            startedAt: prev.startedAt ?? Date.now(),
            error: null,
          }));
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          cleanupPeerCall(null, true);
        }
      };

      return pc;
    },
    [attachLocalMeter, attachRemoteMeter, cleanupPeerCall, sendWs, stopRing]
  );

  // Incoming WebSocket/P2P shared signal processor
  const handleTypingEvent = useCallback(
    (fromId: string, name: string, isTyping: boolean) => {
      if (!fromId || fromId === clientId) return;
      if (typingTimersRef.current[fromId]) {
        clearTimeout(typingTimersRef.current[fromId]);
      }
      if (isTyping) {
        setTypingPeers((prev) => ({ ...prev, [fromId]: name }));
        typingTimersRef.current[fromId] = setTimeout(() => {
          setTypingPeers((prev) => {
            const next = { ...prev };
            delete next[fromId];
            return next;
          });
        }, 3500);
      } else {
        setTypingPeers((prev) => {
          const next = { ...prev };
          delete next[fromId];
          return next;
        });
      }
    },
    [clientId]
  );

  // Attach P2P signal sending helper
  const sendP2PPacket = useCallback((payload: Record<string, unknown>) => {
    if (p2pRoleRef.current === 'host') {
      for (const conn of peerConnsRef.current.values()) {
        if (conn.open) conn.send(payload);
      }
    } else if (hostConnRef.current?.open) {
      hostConnRef.current.send(payload);
    }
  }, []);

  const wireMediaCall = useCallback(
    (call: MediaConnection) => {
      mediaCallRef.current = call;
      call.on('stream', (remoteStream) => {
        stopRing();
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
          remoteAudioRef.current.play().catch(() => {});
        }
        attachRemoteMeter(remoteStream);
        setCallState((prev) => ({
          ...prev,
          status: 'connected',
          startedAt: prev.startedAt ?? Date.now(),
          error: null,
        }));
      });
      call.on('close', () => {
        cleanupPeerCall(null, true);
      });
      call.on('error', () => {
        cleanupPeerCall(null, true);
      });
    },
    [attachRemoteMeter, cleanupPeerCall, stopRing]
  );

  // SERVER (WebSocket) mode
  useEffect(() => {
    if (transportMode !== 'server') return;

    let closedByUser = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let everConnected = false;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const url = `${protocol}://${window.location.host}/ws`;
      setConnection(attempt === 0 ? 'connecting' : 'reconnecting');

      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        everConnected = true;
        setConnection('connected');
        setWaitingForHost(false);
        ws.send(
          JSON.stringify({
            type: 'join',
            roomId,
            clientId,
            name: displayName || 'Visitor',
            role,
            roomTitle: initialTitle,
            roomGreeting: initialGreeting,
          })
        );
      };

      ws.onmessage = async (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = typeof data.type === 'string' ? data.type : '';

        if (type === 'room_state') {
          const meta = data.room as RoomMeta;
          setRoom(meta);
          onRoomMetaRef.current?.(meta);
          setParticipants((data.participants as Participant[]) || []);
          setMessages((data.messages as ChatMessage[]) || []);
          return;
        }

        if (type === 'room_updated') {
          const meta = data.room as RoomMeta;
          setRoom(meta);
          onRoomMetaRef.current?.(meta);
          return;
        }

        if (type === 'presence') {
          setParticipants((data.participants as Participant[]) || []);
          return;
        }

        if (type === 'chat') {
          const message = data.message as ChatMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === message.id)) return prev;
            return [...prev, message];
          });
          if (message.senderId !== clientId && soundEnabledRef.current) {
            playMessageChime();
          }
          handleTypingEvent(message.senderId, message.senderName, false);
          return;
        }

        if (type === 'reaction_updated') {
          const messageId = String(data.messageId || '');
          const reactions = (data.reactions as Record<string, string[]>) || {};
          setMessages((prev) =>
            prev.map((m) => (m.id === messageId ? { ...m, reactions } : m))
          );
          return;
        }

        if (type === 'chat_cleared') {
          setMessages([]);
          return;
        }

        if (type === 'typing') {
          handleTypingEvent(
            String(data.clientId || ''),
            String(data.name || 'Visitor'),
            Boolean(data.isTyping)
          );
          return;
        }

        if (type === 'peer_left') {
          const leftId = String(data.clientId || '');
          handleTypingEvent(leftId, '', false);
          if (callStateRef.current.peerId === leftId && callStateRef.current.status !== 'idle') {
            cleanupPeerCall(null, true);
          }
          return;
        }

        if (type === 'call_invite') {
          const callId = String(data.callId || '');
          const fromId = String(data.fromId || '');
          const fromName = String(data.fromName || 'Visitor');
          if (!fromId || fromId === clientId) return;
          if (callStateRef.current.status !== 'idle') {
            sendWs({ type: 'call_decline', targetId: fromId, callId, reason: 'busy' });
            return;
          }
          startRing();
          setCallState({
            ...INITIAL_CALL,
            status: 'incoming',
            callId,
            peerId: fromId,
            peerName: fromName,
          });
          return;
        }

        if (type === 'call_accept') {
          const callId = String(data.callId || '');
          const fromId = String(data.fromId || '');
          const fromName = String(data.fromName || 'Visitor');
          if (callStateRef.current.status !== 'calling' || callStateRef.current.callId !== callId) {
            return;
          }
          stopRing();
          setCallState((prev) => ({
            ...prev,
            status: 'connecting',
            peerId: fromId,
            peerName: fromName,
            error: null,
          }));
          try {
            const pc = await createPeerConnection(fromId, callId);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWs({
              type: 'webrtc_offer',
              targetId: fromId,
              callId,
              sdp: offer,
            });
          } catch {
            sendWs({ type: 'call_end', targetId: fromId, callId });
            cleanupPeerCall('mic_error', false);
          }
          return;
        }

        if (type === 'call_decline') {
          const callId = String(data.callId || '');
          if (callStateRef.current.callId === callId) {
            cleanupPeerCall(null, true);
          }
          return;
        }

        if (type === 'call_end') {
          const callId = String(data.callId || '');
          if (!callId || callStateRef.current.callId === callId) {
            cleanupPeerCall(null, true);
          }
          return;
        }

        if (type === 'webrtc_offer') {
          const callId = String(data.callId || '');
          const fromId = String(data.fromId || '');
          const sdp = data.sdp as RTCSessionDescriptionInit;
          if (!fromId || !sdp) return;
          if (!pcRef.current) {
            try {
              await createPeerConnection(fromId, callId);
            } catch {
              sendWs({ type: 'call_end', targetId: fromId, callId });
              cleanupPeerCall('mic_error', false);
              return;
            }
          }
          const pc = pcRef.current;
          if (!pc) return;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            await flushIceQueue(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendWs({
              type: 'webrtc_answer',
              targetId: fromId,
              callId,
              sdp: answer,
            });
          } catch {
            cleanupPeerCall(null, true);
          }
          return;
        }

        if (type === 'webrtc_answer') {
          const sdp = data.sdp as RTCSessionDescriptionInit;
          const pc = pcRef.current;
          if (!pc || !sdp) return;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            await flushIceQueue(pc);
          } catch {
            cleanupPeerCall(null, true);
          }
          return;
        }

        if (type === 'webrtc_ice') {
          const candidate = data.candidate as RTCIceCandidateInit;
          if (!candidate) return;
          const pc = pcRef.current;
          if (pc && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch {
              // ignore
            }
          } else {
            iceQueueRef.current.push(candidate);
          }
        }
      };

      ws.onclose = () => {
        if (closedByUser) return;
        attempt += 1;
        // Automatically switch to PeerJS P2P mode if no backend WebSocket exists
        if (!everConnected && attempt >= 2) {
          setTransportMode('p2p');
          return;
        }
        setConnection('reconnecting');
        const delay = Math.min(8000, 1000 * attempt);
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        // handled by onclose
      };
    };

    connect();

    const typingTimers = typingTimersRef.current;

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      for (const timer of Object.values(typingTimers)) {
        clearTimeout(timer);
      }
      cleanupPeerCall(null, false);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [
    cleanupPeerCall,
    clientId,
    createPeerConnection,
    displayName,
    flushIceQueue,
    handleTypingEvent,
    initialGreeting,
    initialTitle,
    role,
    roomId,
    sendWs,
    startRing,
    stopRing,
    transportMode,
  ]);

  // PEERJS (P2P / GitHub Pages static hosting) mode
  useEffect(() => {
    if (transportMode !== 'p2p') return;

    let destroyed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const hostPeerId = p2pHostPeerId(roomId);
    const actingAsHost = role === 'host';
    p2pRoleRef.current = actingAsHost ? 'host' : 'guest';

    const cached = loadLocalRoomCache(roomId);
    const baseRoom: RoomMeta = cached?.room || {
      id: roomId,
      title: initialTitle?.trim() || formatSlugTitle(roomId) || 'DirectLine Desk',
      greeting:
        initialGreeting?.trim() ||
        'Send a message or start a browser voice call. No SIM or phone number needed.',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    if (initialTitle?.trim()) baseRoom.title = initialTitle.trim();
    if (initialGreeting?.trim()) baseRoom.greeting = initialGreeting.trim();

    p2pMetaRef.current = {
      room: baseRoom,
      messages: cached?.messages || [],
    };

    if (actingAsHost) {
      setRoom(baseRoom);
      setMessages(cached?.messages || []);
      onRoomMetaRef.current?.(baseRoom);
    }

    const peerParticipants = new Map<string, Participant>();

    const buildPresence = (): Participant[] => {
      const list: Participant[] = [
        {
          clientId,
          name: p2pProfileRef.current.name,
          role: p2pProfileRef.current.role,
          joinedAt: Date.now(),
        },
      ];
      for (const p of peerParticipants.values()) {
        if (p.clientId !== clientId) list.push(p);
      }
      return list;
    };

    const broadcastHost = (payload: Record<string, unknown>, exceptConn?: DataConnection) => {
      for (const conn of peerConnsRef.current.values()) {
        if (exceptConn && conn === exceptConn) continue;
        if (conn.open) conn.send(payload);
      }
    };

    const relayOrDeliverToTarget = (
      targetClientId: string | undefined,
      payload: Record<string, unknown>,
      exceptConn?: DataConnection
    ) => {
      if (!targetClientId) {
        broadcastHost(payload, exceptConn);
        return;
      }
      const targetPeer = p2pClientToPeerIdRef.current.get(targetClientId);
      if (targetPeer) {
        const conn = peerConnsRef.current.get(targetPeer);
        if (conn && conn.open) conn.send(payload);
      }
    };

    const handleP2PSignal = (data: Record<string, unknown>, sourceConn?: DataConnection) => {
      const type = typeof data.type === 'string' ? data.type : '';

      if (type === 'join' && actingAsHost && sourceConn) {
        const guestClientId = String(data.clientId || sourceConn.peer);
        const guestName = String(data.name || 'Visitor').slice(0, 40);
        const guestRole: ParticipantRole = data.role === 'host' ? 'host' : 'guest';
        p2pClientToPeerIdRef.current.set(guestClientId, sourceConn.peer);
        peerParticipants.set(sourceConn.peer, {
          clientId: guestClientId,
          name: guestName,
          role: guestRole,
          joinedAt: Date.now(),
        });
        const list = buildPresence();
        setParticipants(list);
        if (p2pMetaRef.current) {
          sourceConn.send({
            type: 'room_state',
            room: p2pMetaRef.current.room,
            participants: list,
            messages: p2pMetaRef.current.messages,
          });
        }
        broadcastHost({ type: 'presence', participants: list }, sourceConn);
        return;
      }

      if (type === 'room_state') {
        const meta = data.room as RoomMeta;
        setRoom(meta);
        onRoomMetaRef.current?.(meta);
        setParticipants((data.participants as Participant[]) || []);
        setMessages((data.messages as ChatMessage[]) || []);
        setWaitingForHost(false);
        return;
      }

      if (type === 'room_updated') {
        const meta = data.room as RoomMeta;
        setRoom(meta);
        if (p2pMetaRef.current) {
          p2pMetaRef.current.room = meta;
          saveLocalRoomCache(meta, p2pMetaRef.current.messages);
        }
        onRoomMetaRef.current?.(meta);
        if (actingAsHost) broadcastHost(data, sourceConn);
        return;
      }

      if (type === 'presence') {
        setParticipants((data.participants as Participant[]) || []);
        return;
      }

      if (type === 'rename' && actingAsHost && sourceConn) {
        const existing = peerParticipants.get(sourceConn.peer);
        if (existing) {
          existing.name = String(data.name || existing.name).slice(0, 40);
          const list = buildPresence();
          setParticipants(list);
          broadcastHost({ type: 'presence', participants: list });
        }
        return;
      }

      if (type === 'chat') {
        const message = data.message as ChatMessage;
        if (!message) return;
        if (p2pMetaRef.current) {
          if (!p2pMetaRef.current.messages.some((m) => m.id === message.id)) {
            p2pMetaRef.current.messages = [...p2pMetaRef.current.messages, message].slice(-200);
            saveLocalRoomCache(p2pMetaRef.current.room, p2pMetaRef.current.messages);
          }
        }
        setMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message];
        });
        if (message.senderId !== clientId && soundEnabledRef.current) {
          playMessageChime();
        }
        handleTypingEvent(message.senderId, message.senderName, false);
        if (actingAsHost) broadcastHost(data, sourceConn);
        return;
      }

      if (type === 'react' && actingAsHost) {
        const messageId = String(data.messageId || '');
        const emoji = String(data.emoji || '');
        const actorId = String(data.actorId || '');
        if (!p2pMetaRef.current) return;
        const target = p2pMetaRef.current.messages.find((m) => m.id === messageId);
        if (!target) return;
        const set = new Set(target.reactions[emoji] || []);
        if (set.has(actorId)) set.delete(actorId);
        else set.add(actorId);
        if (set.size === 0) delete target.reactions[emoji];
        else target.reactions[emoji] = Array.from(set);
        saveLocalRoomCache(p2pMetaRef.current.room, p2pMetaRef.current.messages);
        const payload = {
          type: 'reaction_updated',
          messageId: target.id,
          reactions: target.reactions,
        };
        setMessages((prev) =>
          prev.map((m) => (m.id === target.id ? { ...m, reactions: target.reactions } : m))
        );
        broadcastHost(payload);
        return;
      }

      if (type === 'reaction_updated') {
        const messageId = String(data.messageId || '');
        const reactions = (data.reactions as Record<string, string[]>) || {};
        setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)));
        return;
      }

      if (type === 'clear_chat') {
        if (p2pMetaRef.current) {
          p2pMetaRef.current.messages = [];
          saveLocalRoomCache(p2pMetaRef.current.room, []);
        }
        setMessages([]);
        if (actingAsHost) broadcastHost({ type: 'chat_cleared' }, sourceConn);
        return;
      }

      if (type === 'chat_cleared') {
        setMessages([]);
        return;
      }

      if (type === 'typing') {
        handleTypingEvent(
          String(data.clientId || ''),
          String(data.name || 'Visitor'),
          Boolean(data.isTyping)
        );
        if (actingAsHost) broadcastHost(data, sourceConn);
        return;
      }

      if (type === 'call_invite') {
        const callId = String(data.callId || '');
        const fromId = String(data.fromId || '');
        const fromName = String(data.fromName || 'Visitor');
        const fromPeerId = String(data.fromPeerId || sourceConn?.peer || '');
        const targetId = data.targetId ? String(data.targetId) : undefined;

        if (fromId && fromPeerId) {
          p2pClientToPeerIdRef.current.set(fromId, fromPeerId);
        }

        if (targetId && targetId !== clientId) {
          if (actingAsHost) relayOrDeliverToTarget(targetId, data, sourceConn);
          return;
        }
        if (actingAsHost && !targetId) {
          broadcastHost(data, sourceConn);
        }
        if (fromId === clientId) return;
        if (callStateRef.current.status !== 'idle') {
          const busyPayload = { type: 'call_decline', callId, fromId: clientId, targetId: fromId, reason: 'busy' };
          if (actingAsHost) relayOrDeliverToTarget(fromId, busyPayload);
          else hostConnRef.current?.send(busyPayload);
          return;
        }
        startRing();
        setCallState({
          ...INITIAL_CALL,
          status: 'incoming',
          callId,
          peerId: fromId,
          peerName: fromName,
        });
        return;
      }

      if (type === 'call_accept') {
        const callId = String(data.callId || '');
        const fromId = String(data.fromId || '');
        const fromPeerId = String(data.fromPeerId || sourceConn?.peer || '');
        const targetId = data.targetId ? String(data.targetId) : undefined;
        if (fromId && fromPeerId) {
          p2pClientToPeerIdRef.current.set(fromId, fromPeerId);
        }
        if (targetId && targetId !== clientId) {
          if (actingAsHost) relayOrDeliverToTarget(targetId, data, sourceConn);
          return;
        }
        if (callStateRef.current.status !== 'calling' || callStateRef.current.callId !== callId) {
          return;
        }
        stopRing();
        setCallState((prev) => ({ ...prev, status: 'connecting', peerId: fromId, error: null }));
        const peer = peerRef.current;
        if (peer && fromPeerId) {
          navigator.mediaDevices
            .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })
            .then((stream) => {
              localStreamRef.current = stream;
              attachLocalMeter(stream);
              const call = peer.call(fromPeerId, stream, { metadata: { callId, fromId: clientId, fromName: p2pProfileRef.current.name } });
              wireMediaCall(call);
            })
            .catch(() => {
              cleanupPeerCall('mic_error', false);
            });
        }
        return;
      }

      if (type === 'call_decline' || type === 'call_end') {
        const targetId = data.targetId ? String(data.targetId) : undefined;
        if (targetId && targetId !== clientId && actingAsHost) {
          relayOrDeliverToTarget(targetId, data, sourceConn);
          return;
        }
        const callId = String(data.callId || '');
        if (!callId || callStateRef.current.callId === callId) {
          cleanupPeerCall(null, true);
        }
      }
    };

    const peer = actingAsHost
      ? new Peer(hostPeerId, { config: ICE_SERVERS })
      : new Peer({ config: ICE_SERVERS });

    peerRef.current = peer;

    const connectToHost = () => {
      if (destroyed || actingAsHost || !peer.open) return;
      setConnection('connecting');
      const conn = peer.connect(hostPeerId, { reliable: true });
      hostConnRef.current = conn;

      conn.on('open', () => {
        if (destroyed) return;
        setConnection('connected');
        setWaitingForHost(false);
        conn.send({
          type: 'join',
          roomId,
          clientId,
          name: p2pProfileRef.current.name,
          role: p2pProfileRef.current.role,
          peerId: peer.id,
        });
      });

      conn.on('data', (raw) => {
        if (raw && typeof raw === 'object') {
          handleP2PSignal(raw as Record<string, unknown>, conn);
        }
      });

      conn.on('close', () => {
        if (destroyed) return;
        setWaitingForHost(true);
        setConnection('reconnecting');
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(connectToHost, 4000);
      });

      conn.on('error', () => {
        if (destroyed) return;
        setWaitingForHost(true);
        setConnection('reconnecting');
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(connectToHost, 4000);
      });
    };

    peer.on('open', () => {
      if (destroyed) return;
      if (actingAsHost) {
        setConnection('connected');
        setWaitingForHost(false);
        setParticipants(buildPresence());
      } else {
        connectToHost();
      }
    });

    peer.on('connection', (conn) => {
      if (!actingAsHost) return;
      peerConnsRef.current.set(conn.peer, conn);
      conn.on('data', (raw) => {
        if (raw && typeof raw === 'object') {
          handleP2PSignal(raw as Record<string, unknown>, conn);
        }
      });
      conn.on('close', () => {
        peerConnsRef.current.delete(conn.peer);
        const departed = peerParticipants.get(conn.peer);
        peerParticipants.delete(conn.peer);
        const list = buildPresence();
        setParticipants(list);
        broadcastHost({ type: 'presence', participants: list });
        if (departed) {
          handleTypingEvent(departed.clientId, '', false);
          if (callStateRef.current.peerId === departed.clientId && callStateRef.current.status !== 'idle') {
            cleanupPeerCall(null, true);
          }
        }
      });
    });

    // Answer incoming PeerJS WebRTC voice call
    peer.on('call', (incomingCall) => {
      if (localStreamRef.current) {
        incomingCall.answer(localStreamRef.current);
        wireMediaCall(incomingCall);
        return;
      }
      navigator.mediaDevices
        .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })
        .then((stream) => {
          localStreamRef.current = stream;
          attachLocalMeter(stream);
          incomingCall.answer(stream);
          wireMediaCall(incomingCall);
        })
        .catch(() => {
          incomingCall.close();
          cleanupPeerCall('mic_error', false);
        });
    });

    peer.on('error', (err) => {
      if (destroyed) return;
      if (err.type === 'peer-unavailable' && !actingAsHost) {
        setWaitingForHost(true);
        setConnection('reconnecting');
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(connectToHost, 4000);
      } else if (err.type === 'unavailable-id' && actingAsHost) {
        // Another tab/device already holds the host ID; switch cleanly to guest P2P role
        p2pRoleRef.current = 'guest';
        peer.destroy();
        if (!destroyed) {
          const guestPeer = new Peer({ config: ICE_SERVERS });
          peerRef.current = guestPeer;
          guestPeer.on('open', () => {
            if (destroyed) return;
            const conn = guestPeer.connect(hostPeerId, { reliable: true });
            hostConnRef.current = conn;
            conn.on('open', () => {
              if (destroyed) return;
              setConnection('connected');
              setWaitingForHost(false);
              conn.send({
                type: 'join',
                roomId,
                clientId,
                name: p2pProfileRef.current.name,
                role: 'guest',
                peerId: guestPeer.id,
              });
            });
            conn.on('data', (raw) => {
              if (raw && typeof raw === 'object') {
                handleP2PSignal(raw as Record<string, unknown>, conn);
              }
            });
          });
          guestPeer.on('call', (incomingCall) => {
            if (localStreamRef.current) {
              incomingCall.answer(localStreamRef.current);
              wireMediaCall(incomingCall);
              return;
            }
            navigator.mediaDevices
              .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })
              .then((stream) => {
                localStreamRef.current = stream;
                attachLocalMeter(stream);
                incomingCall.answer(stream);
                wireMediaCall(incomingCall);
              })
              .catch(() => {
                incomingCall.close();
                cleanupPeerCall('mic_error', false);
              });
          });
        }
      }
    });

    const typingTimers = typingTimersRef.current;

    return () => {
      destroyed = true;
      if (retryTimer) clearTimeout(retryTimer);
      for (const timer of Object.values(typingTimers)) {
        clearTimeout(timer);
      }
      cleanupPeerCall(null, false);
      for (const conn of peerConnsRef.current.values()) {
        conn.close();
      }
      peerConnsRef.current.clear();
      hostConnRef.current?.close();
      hostConnRef.current = null;
      peer.destroy();
      peerRef.current = null;
    };
  }, [
    attachLocalMeter,
    cleanupPeerCall,
    clientId,
    handleTypingEvent,
    initialGreeting,
    initialTitle,
    role,
    roomId,
    startRing,
    stopRing,
    transportMode,
    wireMediaCall,
  ]);

  const sendMessage = useCallback(
    (text: string, replyToId?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (transportModeRef.current === 'p2p') {
        const msg: ChatMessage = {
          id: makeUuid(),
          roomId,
          senderId: clientId,
          senderName: p2pProfileRef.current.name,
          senderRole: p2pProfileRef.current.role,
          text: trimmed,
          timestamp: Date.now(),
          replyToId,
          reactions: {},
        };
        if (p2pMetaRef.current) {
          p2pMetaRef.current.messages = [...p2pMetaRef.current.messages, msg].slice(-200);
          saveLocalRoomCache(p2pMetaRef.current.room, p2pMetaRef.current.messages);
        }
        setMessages((prev) => [...prev, msg]);
        sendP2PPacket({ type: 'chat', message: msg });
        sendP2PPacket({ type: 'typing', clientId, name: p2pProfileRef.current.name, isTyping: false });
        return;
      }
      sendWs({ type: 'chat', text: trimmed, replyToId });
      sendWs({ type: 'typing', isTyping: false });
    },
    [clientId, roomId, sendP2PPacket, sendWs]
  );

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      if (transportModeRef.current === 'p2p') {
        sendP2PPacket({ type: 'typing', clientId, name: p2pProfileRef.current.name, isTyping });
        return;
      }
      sendWs({ type: 'typing', isTyping });
    },
    [clientId, sendP2PPacket, sendWs]
  );

  const toggleReaction = useCallback(
    (messageId: string, emoji: string) => {
      if (transportModeRef.current === 'p2p') {
        if (p2pRoleRef.current === 'host' && p2pMetaRef.current) {
          const target = p2pMetaRef.current.messages.find((m) => m.id === messageId);
          if (!target) return;
          const set = new Set(target.reactions[emoji] || []);
          if (set.has(clientId)) set.delete(clientId);
          else set.add(clientId);
          if (set.size === 0) delete target.reactions[emoji];
          else target.reactions[emoji] = Array.from(set);
          saveLocalRoomCache(p2pMetaRef.current.room, p2pMetaRef.current.messages);
          setMessages((prev) =>
            prev.map((m) => (m.id === target.id ? { ...m, reactions: target.reactions } : m))
          );
          sendP2PPacket({
            type: 'reaction_updated',
            messageId: target.id,
            reactions: target.reactions,
          });
        } else {
          sendP2PPacket({ type: 'react', messageId, emoji, actorId: clientId });
        }
        return;
      }
      sendWs({ type: 'react', messageId, emoji });
    },
    [clientId, sendP2PPacket, sendWs]
  );

  const clearChat = useCallback(() => {
    if (transportModeRef.current === 'p2p') {
      if (p2pMetaRef.current) {
        p2pMetaRef.current.messages = [];
        saveLocalRoomCache(p2pMetaRef.current.room, []);
      }
      setMessages([]);
      sendP2PPacket({ type: 'clear_chat' });
      return;
    }
    sendWs({ type: 'clear_chat' });
  }, [sendP2PPacket, sendWs]);

  const updateRoomInfo = useCallback(
    (title: string, greeting: string) => {
      if (transportModeRef.current === 'p2p') {
        const nextRoom: RoomMeta = {
          ...(p2pMetaRef.current?.room || {
            id: roomId,
            title,
            greeting,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          }),
          title,
          greeting,
          updatedAt: Date.now(),
        };
        if (p2pMetaRef.current) {
          p2pMetaRef.current.room = nextRoom;
          saveLocalRoomCache(nextRoom, p2pMetaRef.current.messages);
        }
        setRoom(nextRoom);
        onRoomMetaRef.current?.(nextRoom);
        sendP2PPacket({ type: 'room_updated', room: nextRoom });
        return;
      }
      sendWs({ type: 'room_update', title, greeting });
    },
    [roomId, sendP2PPacket, sendWs]
  );

  const updateProfile = useCallback(
    (nextName: string, nextRole: ParticipantRole) => {
      p2pProfileRef.current = { name: nextName, role: nextRole };
      if (transportModeRef.current === 'p2p') {
        setParticipants((prev) =>
          prev.map((p) => (p.clientId === clientId ? { ...p, name: nextName, role: nextRole } : p))
        );
        sendP2PPacket({ type: 'rename', name: nextName, role: nextRole });
        return;
      }
      sendWs({ type: 'rename', name: nextName, role: nextRole });
    },
    [clientId, sendP2PPacket, sendWs]
  );

  const startVoiceCall = useCallback(
    async (targetId?: string, targetName?: string) => {
      const others = participants.filter((p) => p.clientId !== clientId);
      if (others.length === 0) {
        setCallState((prev) => ({ ...prev, error: 'nobody_online' }));
        return;
      }

      const recipient = targetId
        ? others.find((p) => p.clientId === targetId) || others[0]
        : others[0];

      try {
        const testStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of testStream.getTracks()) {
          track.stop();
        }
      } catch {
        setCallState({ ...INITIAL_CALL, error: 'mic_error' });
        return;
      }

      const callId = makeUuid();

      setCallState({
        ...INITIAL_CALL,
        status: 'calling',
        callId,
        peerId: recipient.clientId,
        peerName: targetName || recipient.name,
      });

      if (transportModeRef.current === 'p2p') {
        sendP2PPacket({
          type: 'call_invite',
          callId,
          targetId: recipient.clientId,
          fromId: clientId,
          fromName: p2pProfileRef.current.name,
          fromPeerId: peerRef.current?.id,
        });
        return;
      }

      sendWs({
        type: 'call_invite',
        callId,
        targetId: targetId || undefined,
      });
    },
    [clientId, participants, sendP2PPacket, sendWs]
  );

  const acceptIncomingCall = useCallback(async () => {
    const current = callStateRef.current;
    if (current.status !== 'incoming' || !current.peerId || !current.callId) return;
    stopRing();
    setCallState((prev) => ({ ...prev, status: 'connecting', error: null }));

    if (transportModeRef.current === 'p2p') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        localStreamRef.current = stream;
        attachLocalMeter(stream);
        sendP2PPacket({
          type: 'call_accept',
          targetId: current.peerId,
          callId: current.callId,
          fromId: clientId,
          fromName: p2pProfileRef.current.name,
          fromPeerId: peerRef.current?.id,
        });
      } catch {
        sendP2PPacket({
          type: 'call_decline',
          targetId: current.peerId,
          callId: current.callId,
          fromId: clientId,
          reason: 'mic_error',
        });
        cleanupPeerCall('mic_error', false);
      }
      return;
    }

    try {
      await createPeerConnection(current.peerId, current.callId);
      sendWs({
        type: 'call_accept',
        targetId: current.peerId,
        callId: current.callId,
      });
    } catch {
      sendWs({
        type: 'call_decline',
        targetId: current.peerId,
        callId: current.callId,
        reason: 'mic_error',
      });
      cleanupPeerCall('mic_error', false);
    }
  }, [attachLocalMeter, cleanupPeerCall, clientId, createPeerConnection, sendP2PPacket, sendWs, stopRing]);

  const declineIncomingCall = useCallback(() => {
    const current = callStateRef.current;
    if (current.peerId && current.callId) {
      if (transportModeRef.current === 'p2p') {
        sendP2PPacket({
          type: 'call_decline',
          targetId: current.peerId,
          callId: current.callId,
          fromId: clientId,
        });
      } else {
        sendWs({
          type: 'call_decline',
          targetId: current.peerId,
          callId: current.callId,
        });
      }
    }
    cleanupPeerCall(null, false);
  }, [cleanupPeerCall, clientId, sendP2PPacket, sendWs]);

  const endVoiceCall = useCallback(() => {
    const current = callStateRef.current;
    if (current.callId) {
      if (transportModeRef.current === 'p2p') {
        sendP2PPacket({
          type: 'call_end',
          targetId: current.peerId || undefined,
          callId: current.callId,
          fromId: clientId,
        });
      } else {
        sendWs({
          type: 'call_end',
          targetId: current.peerId || undefined,
          callId: current.callId,
        });
      }
    }
    cleanupPeerCall(null, true);
  }, [cleanupPeerCall, clientId, sendP2PPacket, sendWs]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !callStateRef.current.isMuted;
    for (const track of stream.getAudioTracks()) {
      track.enabled = !nextMuted;
    }
    setCallState((prev) => ({ ...prev, isMuted: nextMuted }));
  }, []);

  const dismissCallError = useCallback(() => {
    setCallState((prev) => ({ ...prev, error: null }));
  }, []);

  return {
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
  };
}
