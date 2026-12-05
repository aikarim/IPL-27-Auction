import type {
  AuctionSettings,
  FranchiseCode,
  RoomStateSnapshot,
} from './types.js';

export type ClientWsMessage =
  | {
      type: 'JOIN_WS';
      roomCode: string;
      participantToken: string;
    }
  | { type: 'SELECT_FRANCHISE'; franchiseCode: FranchiseCode | null }
  | { type: 'ASSIGN_RANDOM_TEAMS' }
  | { type: 'KICK_PARTICIPANT'; targetParticipantId: string }
  | { type: 'UPDATE_SETTINGS'; settings: AuctionSettings }
  | { type: 'START_AUCTION' }
  | { type: 'ENTER_SLOT_NOW' }
  | { type: 'PLACE_BID'; amountLakhs?: number }
  | { type: 'PASS_PLAYER' }
  | { type: 'SET_AUTO_BID'; maxLakhs: number | null }
  | { type: 'PAUSE_AUCTION' }
  | { type: 'RESUME_AUCTION' }
  | { type: 'SKIP_SLOT' }
  | { type: 'REOPEN_PLAYERS'; playerIds: string[] }
  | { type: 'END_AUCTION' }
  | { type: 'SEND_CHAT'; kind: 'chat' | 'emoji'; content: string }
  | { type: 'PING'; clientTime: number };

export type ServerWsMessage =
  | { type: 'STATE_SYNC'; snapshot: RoomStateSnapshot }
  | {
      type: 'EVENT_ALERT';
      event:
        | 'ROOM_JOINED'
        | 'AUCTION_STARTED'
        | 'SLOT_STARTED'
        | 'PLAYER_REVEALED'
        | 'BID_PLACED'
        | 'PLAYER_SOLD'
        | 'PLAYER_UNSOLD'
        | 'SLOT_SKIPPED'
        | 'AUCTION_PAUSED'
        | 'AUCTION_RESUMED'
        | 'ACCELERATED_STARTED'
        | 'AUCTION_COMPLETED'
        | 'KICKED';
      message: string;
      franchiseCode?: FranchiseCode | null;
      amountLakhs?: number | null;
      playerName?: string | null;
    }
  | { type: 'ERROR'; code: string; message: string }
  | { type: 'PONG'; clientTime: number; serverTime: number };
