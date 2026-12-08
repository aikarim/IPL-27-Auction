import { create } from 'zustand';
import type { ClientWsMessage, ServerWsMessage } from '@shared/protocol';
import type { RoomStateSnapshot } from '@shared/types';
import { getWsUrl } from '@/lib/api';
import { soundEngine, type SoundPreferences } from '@/utils/soundEngine';

export type ThemeMode = 'dark' | 'light';
export type RoomTabId = 'stage' | 'squads' | 'history' | 'results';

interface SavedRoomSession {
  participantId: string;
  participantToken: string;
  displayName: string;
}

interface ToastItem {
  id: string;
  tone: 'info' | 'success' | 'error' | 'warning';
  message: string;
}

interface ArenaStore {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;

  soundPrefs: SoundPreferences;
  updateSoundPrefs: (patch: Partial<SoundPreferences>) => void;
  toggleMute: () => void;

  roomActiveTab: RoomTabId;
  setRoomActiveTab: (tab: RoomTabId) => void;

  snapshot: RoomStateSnapshot | null;
  participantId: string | null;
  participantToken: string | null;
  wsStatus: 'disconnected' | 'connecting' | 'connected';
  clockOffsetMs: number;
  lastError: string | null;
  toasts: ToastItem[];
  pushToast: (tone: ToastItem['tone'], message: string) => void;
  dismissToast: (id: string) => void;

  setSessionCredentials: (roomCode: string, creds: SavedRoomSession) => void;
  getSavedSession: (roomCode: string) => SavedRoomSession | null;
  setSnapshot: (snapshot: RoomStateSnapshot | null) => void;

  connectRoomWs: (roomCode: string, token: string, participantId: string) => void;
  disconnectWs: () => void;
  sendWs: (msg: ClientWsMessage) => void;
}

let wsInstance: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let activeRoomTarget: { roomCode: string; token: string; participantId: string } | null = null;
let manualClose = false;

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('ipl-arena-theme');
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function applyThemeDom(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.style.colorScheme = theme;
  try {
    localStorage.setItem('ipl-arena-theme', theme);
  } catch {
    // ignore
  }
}

export const useArenaStore = create<ArenaStore>((set, get) => ({
  theme: getInitialTheme(),
  toggleTheme: () => {
    const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
    applyThemeDom(next);
    set({ theme: next });
  },
  setTheme: (mode) => {
    applyThemeDom(mode);
    set({ theme: mode });
  },

  soundPrefs: soundEngine.getPrefs(),
  updateSoundPrefs: (patch) => {
    soundEngine.unlock();
    const updated = soundEngine.setPrefs(patch);
    set({ soundPrefs: { ...updated } });
  },
  toggleMute: () => {
    soundEngine.unlock();
    const current = get().soundPrefs;
    const updated = soundEngine.setPrefs({ enabled: !current.enabled });
    set({ soundPrefs: { ...updated } });
  },

  roomActiveTab: 'stage',
  setRoomActiveTab: (tab) => set({ roomActiveTab: tab }),

  snapshot: null,
  participantId: null,
  participantToken: null,
  wsStatus: 'disconnected',
  clockOffsetMs: 0,
  lastError: null,
  toasts: [],

  pushToast: (tone, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, tone, message }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4200);
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  setSessionCredentials: (roomCode, creds) => {
    try {
      localStorage.setItem(`ipl-arena-room-${roomCode.toUpperCase()}`, JSON.stringify(creds));
    } catch {
      // ignore
    }
    set({ participantId: creds.participantId, participantToken: creds.participantToken });
  },

  getSavedSession: (roomCode) => {
    try {
      const raw = localStorage.getItem(`ipl-arena-room-${roomCode.toUpperCase()}`);
      return raw ? (JSON.parse(raw) as SavedRoomSession) : null;
    } catch {
      return null;
    }
  },

  setSnapshot: (snapshot) => {
    if (snapshot) {
      set({
        snapshot,
        clockOffsetMs: snapshot.serverTime - Date.now(),
      });
    } else {
      set({ snapshot: null });
    }
  },

  connectRoomWs: (roomCode, token, participantId) => {
    activeRoomTarget = { roomCode: roomCode.toUpperCase(), token, participantId };
    manualClose = false;

    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (wsInstance) {
      try {
        wsInstance.close();
      } catch {
        // ignore
      }
      wsInstance = null;
    }

    set({ wsStatus: 'connecting', participantId, participantToken: token });
    const ws = new WebSocket(getWsUrl());
    wsInstance = ws;

    ws.onopen = () => {
      if (ws !== wsInstance) return;
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      set({ wsStatus: 'connected', lastError: null });
      ws.send(
        JSON.stringify({
          type: 'JOIN_WS',
          roomCode: activeRoomTarget!.roomCode,
          participantToken: activeRoomTarget!.token,
        } satisfies ClientWsMessage)
      );
      pingTimer = setInterval(() => {
        if (ws === wsInstance && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'PING', clientTime: Date.now() } satisfies ClientWsMessage));
        }
      }, 10000);
    };

    ws.onmessage = (evt) => {
      if (ws !== wsInstance) return;
      try {
        const msg = JSON.parse(evt.data) as ServerWsMessage;
        if (msg.type === 'PONG') {
          const rtt = Date.now() - msg.clientTime;
          if (rtt >= 0 && rtt <= 3000) {
            const rttHalf = Math.floor(rtt / 2);
            set({ clockOffsetMs: msg.serverTime + rttHalf - Date.now() });
          }
          return;
        }
        if (msg.type === 'STATE_SYNC') {
          const prevSnap = get().snapshot;
          const myId = get().participantId;
          // Outbid sound detection when you previously held highest bid and lost it
          if (
            prevSnap &&
            myId &&
            prevSnap.phase === 'bidding' &&
            msg.snapshot.phase === 'bidding' &&
            prevSnap.currentPlayerId === msg.snapshot.currentPlayerId &&
            prevSnap.highestBidderParticipantId === myId &&
            msg.snapshot.highestBidderParticipantId !== myId
          ) {
            soundEngine.playOutbid();
          }

          set({
            snapshot: msg.snapshot,
            clockOffsetMs: msg.snapshot.serverTime - Date.now(),
          });
          return;
        }
        if (msg.type === 'EVENT_ALERT') {
          switch (msg.event) {
            case 'AUCTION_STARTED':
              soundEngine.playAuctionOpen();
              get().pushToast('success', msg.message);
              break;
            case 'SLOT_STARTED':
              soundEngine.playSlotComplete();
              break;
            case 'PLAYER_REVEALED':
              soundEngine.playPlayerReveal();
              break;
            case 'BID_PLACED':
              soundEngine.playBidPlaced();
              break;
            case 'PLAYER_SOLD':
              soundEngine.playSold();
              get().pushToast('success', msg.message);
              break;
            case 'PLAYER_UNSOLD':
              soundEngine.playUnsold();
              get().pushToast('warning', msg.message);
              break;
            case 'AUCTION_COMPLETED':
              soundEngine.playAuctionWinner();
              get().pushToast('success', msg.message);
              break;
            case 'SLOT_SKIPPED':
            case 'AUCTION_PAUSED':
            case 'AUCTION_RESUMED':
            case 'ACCELERATED_STARTED':
              get().pushToast('info', msg.message);
              break;
            case 'KICKED':
              get().pushToast('error', msg.message);
              break;
          }
          return;
        }
        if (msg.type === 'ERROR') {
          set({ lastError: msg.message });
          get().pushToast('error', msg.message);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      if (ws !== wsInstance) return;
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      set({ wsStatus: 'disconnected' });
      if (!manualClose && activeRoomTarget) {
        reconnectTimer = setTimeout(() => {
          if (activeRoomTarget && !manualClose) {
            get().connectRoomWs(
              activeRoomTarget.roomCode,
              activeRoomTarget.token,
              activeRoomTarget.participantId
            );
          }
        }, 1800);
      }
    };
  },

  disconnectWs: () => {
    manualClose = true;
    activeRoomTarget = null;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (wsInstance) {
      try {
        wsInstance.close();
      } catch {
        // ignore
      }
      wsInstance = null;
    }
    set({ wsStatus: 'disconnected', snapshot: null, clockOffsetMs: 0 });
  },

  sendWs: (msg) => {
    soundEngine.unlock();
    if (!wsInstance || wsInstance.readyState !== WebSocket.OPEN) {
      get().pushToast('error', 'Reconnecting to auction server...');
      return;
    }
    wsInstance.send(JSON.stringify(msg));
  },
}));
