export type FranchiseCode =
  | 'CSK'
  | 'MI'
  | 'RCB'
  | 'KKR'
  | 'SRH'
  | 'RR'
  | 'DC'
  | 'PBKS'
  | 'GT'
  | 'LSG';

export type PlayerRole = 'BATTER' | 'BOWLER' | 'ALL-ROUNDER' | 'WICKETKEEPER';
export type CuaStatus = 'Capped' | 'Uncapped' | 'Associate';
export type AuctionFormat = 'retained_2027' | 'mega_fresh';

export interface FranchiseInfo {
  code: FranchiseCode;
  name: string;
  shortName: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  textOnPrimary: string;
  motto: string;
  titles: number;
}

export interface BidIncrementSlab {
  upToLakhs: number | null; // null = infinity (top bracket)
  incrementLakhs: number;
}

export interface AuctionSettings {
  roomName: string;
  isPublic: boolean;
  minParticipants: number;
  maxParticipants: number;
  timerDurationSec: number;
  startingPurseLakhs: number;
  applyRetentionDeductions: boolean;
  includeRetainedPlayers: boolean;
  maxSquadSize: number;
  minSquadSize: number;
  maxOverseas: number;
  reserveMinSquadBudget: boolean;
  soundEnabledByDefault: boolean;
  autoBidEnabled: boolean;
  auctionFormat: AuctionFormat;
  incrementSlabs: BidIncrementSlab[];
}

export interface PlayerSlot {
  setNo: number;
  setCode: string;
  categoryName: string;
  playerCount: number;
}

export interface AuctionPlayerRecord {
  id: string;
  srNo: number;
  setNo: number;
  setCode: string;
  firstName: string;
  surname: string;
  fullName: string;
  country: string;
  isOverseas: boolean;
  stateAssociation: string | null;
  dob: string | null;
  age: number | null;
  specialism: PlayerRole;
  battingStyle: string | null;
  bowlingStyle: string | null;
  testCaps: number | null;
  odiCaps: number | null;
  t20Caps: number | null;
  iplCaps: number | null;
  ipl2026Team: string | null;
  ipl2026Matches: number | null;
  cuaStatus: CuaStatus;
  basePriceLakhs: number;
  imageUrl?: string | null;
}

export interface RetainedPlayerRecord {
  id: string;
  franchiseCode: FranchiseCode;
  fullName: string;
  rawName: string;
  isOverseas: boolean;
  isTraded: boolean;
  country: string;
  role: PlayerRole | null;
  salaryLakhs: number;
  battingStyle?: string | null;
  bowlingStyle?: string | null;
  age?: number | null;
  imageUrl?: string | null;
}

export interface TeamRetentionSummary {
  franchiseCode: FranchiseCode;
  retainedCount: number;
  overseasCount: number;
  totalSpentLakhs: number;
  retentionDeductionLakhs: number;
  salaryCapAvailableLakhs: number;
  impliedSalaryCapLakhs: number;
}

export interface DatasetAudit {
  auctionSourceFile: string;
  retainedSourceFile: string;
  auctionPlayerCount: number;
  slotCount: number;
  retainedPlayerCount: number;
  impliedRetainedSalaryCapLakhs: number;
  duplicateAuctionNames: string[];
  duplicateRetainedNames: string[];
  crossListOverlap: string[];
  notes: string[];
  teamSummaries: Record<FranchiseCode, TeamRetentionSummary>;
}

export interface RoomParticipant {
  id: string;
  roomId: string;
  displayName: string;
  isHost: boolean;
  isSpectator: boolean;
  franchiseCode: FranchiseCode | null;
  connected: boolean;
  joinedAt: number;
  lastSeenAt: number;
}

export type AuctionPhase =
  | 'waiting'
  | 'slot_intro'
  | 'bidding'
  | 'sold_reveal'
  | 'unsold_reveal'
  | 'paused'
  | 'unsold_pool'
  | 'completed';

export type AuctionPoolItemStatus = 'pending' | 'active' | 'sold' | 'unsold' | 'skipped';

export interface AuctionPoolItem {
  playerId: string;
  setNo: number;
  setCode: string;
  orderIndex: number;
  status: AuctionPoolItemStatus;
  soldToFranchise: FranchiseCode | null;
  soldToParticipantId: string | null;
  soldPriceLakhs: number | null;
  isAccelerated: boolean;
}

export interface BidRecord {
  id: string;
  roomId: string;
  playerId: string;
  participantId: string;
  franchiseCode: FranchiseCode;
  bidderName: string;
  amountLakhs: number;
  isAutoBid: boolean;
  timestamp: number;
}

export interface SquadPlayerEntry {
  id: string;
  playerId: string;
  fullName: string;
  franchiseCode: FranchiseCode;
  isOverseas: boolean;
  country: string;
  role: PlayerRole | null;
  priceLakhs: number;
  acquisitionType: 'retained' | 'traded' | 'auction' | 'accelerated';
  setCode?: string;
  cuaStatus?: CuaStatus;
  battingStyle?: string | null;
  bowlingStyle?: string | null;
  age?: number | null;
  iplCaps?: number | null;
  imageUrl?: string | null;
  acquiredAt: number;
}

export interface TransactionRecord {
  id: string;
  roomId: string;
  type: 'retention' | 'retention_deduction' | 'auction_sale' | 'accelerated_sale' | 'unsold' | 'slot_skipped';
  franchiseCode: FranchiseCode | null;
  playerId: string | null;
  playerName: string | null;
  amountLakhs: number;
  description: string;
  timestamp: number;
}

export interface RoomMessage {
  id: string;
  roomId: string;
  senderId: string | null;
  senderName: string;
  franchiseCode: FranchiseCode | null;
  kind: 'chat' | 'emoji' | 'system';
  content: string;
  timestamp: number;
}

export interface TeamLedger {
  franchiseCode: FranchiseCode;
  participantId: string | null;
  ownerName: string | null;
  startingPurseLakhs: number;
  retainedSpendLakhs: number;
  retentionDeductionLakhs: number;
  auctionSpendLakhs: number;
  remainingPurseLakhs: number;
  retainedCount: number;
  auctionBoughtCount: number;
  totalSquadCount: number;
  indianCount: number;
  overseasCount: number;
  squadSlotsRemaining: number;
  overseasSlotsRemaining: number;
  minSquadRemaining: number;
  maxSafeBidLakhs: number;
  squad: SquadPlayerEntry[];
}

export interface RoomSummary {
  id: string;
  code: string;
  name: string;
  hostName: string;
  isPublic: boolean;
  phase: AuctionPhase;
  participantCount: number;
  spectatorCount: number;
  maxParticipants: number;
  auctionFormat: AuctionFormat;
  createdAt: number;
}

export interface RoomStateSnapshot {
  id: string;
  code: string;
  settings: AuctionSettings;
  phase: AuctionPhase;
  phaseBeforePause: AuctionPhase | null;
  serverTime: number;
  timerEndsAt: number | null;
  pausedRemainingMs: number | null;
  phaseRevealEndsAt: number | null;
  currentSlotNo: number | null;
  currentPlayerId: string | null;
  currentBidLakhs: number | null;
  highestBidderParticipantId: string | null;
  highestBidderFranchise: FranchiseCode | null;
  passedParticipantIds: string[];
  autoBidLimits: Record<string, number>; // participantId -> maxLakhs for current player
  participants: RoomParticipant[];
  pool: AuctionPoolItem[];
  slots: PlayerSlot[];
  playersById: Record<string, AuctionPlayerRecord>;
  currentPlayerBids: BidRecord[];
  allBids: BidRecord[];
  ledgers: Record<FranchiseCode, TeamLedger>;
  retentionDeductions: Record<FranchiseCode, number>;
  transactions: TransactionRecord[];
  messages: RoomMessage[];
  datasetLabel: string;
  createdAt: number;
}

export interface BidEligibilityResult {
  canBid: boolean;
  reason: string | null;
  nextBidLakhs: number | null;
  maxSafeBidLakhs: number;
}
