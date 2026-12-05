import { nanoid } from 'nanoid';
import { FRANCHISE_CODES, FRANCHISE_MAP } from '../../../shared/franchises.js';
import { formatCrores, getNextValidBidLakhs } from '../../../shared/money.js';
import { evaluateBidEligibility, buildTeamLedgers } from '../../../shared/rules.js';
import type { ServerWsMessage } from '../../../shared/protocol.js';
import type {
  AuctionPhase,
  AuctionPoolItem,
  AuctionSettings,
  BidRecord,
  FranchiseCode,
  RoomMessage,
  RoomParticipant,
  RoomStateSnapshot,
  RoomSummary,
  SquadPlayerEntry,
  TransactionRecord,
} from '../../../shared/types.js';
import type { ArenaDatabase } from '../db.js';
import type { DatasetBundle } from '../dataset.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SLOT_INTRO_MS = 4200;
const SOLD_REVEAL_MS = 3200;
const UNSOLD_REVEAL_MS = 2400;

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface InternalRoom {
  snapshot: RoomStateSnapshot;
  squadEntries: SquadPlayerEntry[];
  participantTokens: Record<string, string>; // participantId -> secret reconnect token
  dataset: DatasetBundle;
  shuffledSlots: Set<number>;
}

export type BroadcastFn = (roomCode: string, payload: ServerWsMessage) => void;

export class RoomManager {
  private roomsByCode = new Map<string, InternalRoom>();
  private db: ArenaDatabase;
  private broadcast: BroadcastFn;
  private getDatasetByKey: (key: string) => DatasetBundle;
  private tickHandle: NodeJS.Timeout | null = null;

  constructor(params: {
    db: ArenaDatabase;
    broadcast: BroadcastFn;
    getDatasetByKey: (key: string) => DatasetBundle;
    autoTick?: boolean;
  }) {
    this.db = params.db;
    this.broadcast = params.broadcast;
    this.getDatasetByKey = params.getDatasetByKey;
    this.hydrateFromDb();

    if (params.autoTick !== false) {
      this.tickHandle = setInterval(() => this.tick(), 250);
    }
  }

  public stop(): void {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }

  private hydrateFromDb(): void {
    const rows = this.db.loadAllRooms();
    for (const row of rows) {
      try {
        const snapshot = JSON.parse(row.snapshot_json) as RoomStateSnapshot;
        const participantTokens = JSON.parse(row.participant_tokens_json) as Record<string, string>;
        const squadEntries: SquadPlayerEntry[] = [];
        for (const code of FRANCHISE_CODES) {
          squadEntries.push(...(snapshot.ledgers[code]?.squad ?? []));
        }
        // Mark all participants disconnected until their WS reconnects
        snapshot.participants = snapshot.participants.map((p) => ({ ...p, connected: false }));
        const dataset = this.getDatasetByKey('ipl_2027_official');
        const retainedRoleMap = new Map(
          dataset.retainedPlayers
            .filter((r) => r.role !== null)
            .map((r) => [r.id, r.role])
        );
        for (const entry of squadEntries) {
          if (entry.role === null && retainedRoleMap.has(entry.playerId)) {
            entry.role = retainedRoleMap.get(entry.playerId)!;
          }
        }
        const shuffledSlots = new Set<number>();
        if (snapshot.currentSlotNo !== null) {
          shuffledSlots.add(snapshot.currentSlotNo);
        }
        const room: InternalRoom = {
          snapshot,
          squadEntries,
          participantTokens,
          dataset,
          shuffledSlots,
        };
        this.rebuildLedgers(room);
        this.roomsByCode.set(snapshot.code, room);
      } catch {
        // Ignore corrupted historical rows safely
      }
    }
  }

  private persist(room: InternalRoom): void {
    room.snapshot.serverTime = Date.now();
    this.db.saveRoom(room.snapshot, room.participantTokens);
  }

  private syncAndBroadcast(room: InternalRoom, alert?: Omit<Extract<ServerWsMessage, { type: 'EVENT_ALERT' }>, 'type'>): void {
    this.rebuildLedgers(room);
    this.persist(room);
    this.broadcast(room.snapshot.code, {
      type: 'STATE_SYNC',
      snapshot: { ...room.snapshot, serverTime: Date.now() },
    });
    if (alert) {
      this.broadcast(room.snapshot.code, { type: 'EVENT_ALERT', ...alert });
    }
  }

  private rebuildLedgers(room: InternalRoom): void {
    room.snapshot.ledgers = buildTeamLedgers({
      settings: room.snapshot.settings,
      participants: room.snapshot.participants,
      squadEntries: room.squadEntries,
      retentionDeductions: room.snapshot.retentionDeductions,
    });
  }

  private buildInitialSquadEntries(room: InternalRoom): void {
    // Keep any auction acquisitions if any exist, replace retained/traded cleanly
    const auctionEntries = room.squadEntries.filter(
      (e) => e.acquisitionType === 'auction' || e.acquisitionType === 'accelerated'
    );
    const retainedEntries: SquadPlayerEntry[] = [];

    if (room.snapshot.settings.includeRetainedPlayers) {
      const now = Date.now();
      for (const r of room.dataset.retainedPlayers) {
        retainedEntries.push({
          id: `sq-${r.id}`,
          playerId: r.id,
          fullName: r.fullName,
          franchiseCode: r.franchiseCode,
          isOverseas: r.isOverseas,
          country: r.country,
          role: r.role,
          priceLakhs: r.salaryLakhs,
          acquisitionType: r.isTraded ? 'traded' : 'retained',
          battingStyle: r.battingStyle ?? null,
          bowlingStyle: r.bowlingStyle ?? null,
          age: r.age ?? null,
          imageUrl: r.imageUrl ?? null,
          acquiredAt: now,
        });
      }
    }

    room.squadEntries = [...retainedEntries, ...auctionEntries];
  }

  private appendSystemChat(room: InternalRoom, content: string): void {
    const msg: RoomMessage = {
      id: `msg-${nanoid(10)}`,
      roomId: room.snapshot.id,
      senderId: null,
      senderName: 'AUCTIONEER',
      franchiseCode: null,
      kind: 'system',
      content,
      timestamp: Date.now(),
    };
    room.snapshot.messages.push(msg);
    if (room.snapshot.messages.length > 250) {
      room.snapshot.messages = room.snapshot.messages.slice(-250);
    }
  }

  private appendTransaction(
    room: InternalRoom,
    tx: Omit<TransactionRecord, 'id' | 'roomId' | 'timestamp'>
  ): void {
    const record: TransactionRecord = {
      id: `tx-${nanoid(10)}`,
      roomId: room.snapshot.id,
      timestamp: Date.now(),
      ...tx,
    };
    room.snapshot.transactions.push(record);
    this.db.appendTransactionLog(record);
  }

  public listPublicRooms(): RoomSummary[] {
    const summaries: RoomSummary[] = [];
    for (const room of this.roomsByCode.values()) {
      const s = room.snapshot;
      if (!s.settings.isPublic) continue;
      const host = s.participants.find((p) => p.isHost);
      const players = s.participants.filter((p) => !p.isSpectator);
      const spectators = s.participants.filter((p) => p.isSpectator);
      summaries.push({
        id: s.id,
        code: s.code,
        name: s.settings.roomName,
        hostName: host?.displayName ?? 'Host',
        isPublic: s.settings.isPublic,
        phase: s.phase,
        participantCount: players.length,
        spectatorCount: spectators.length,
        maxParticipants: s.settings.maxParticipants,
        auctionFormat: s.settings.auctionFormat,
        createdAt: s.createdAt,
      });
    }
    return summaries.sort((a, b) => b.createdAt - a.createdAt);
  }

  public getRoomSnapshot(code: string): RoomStateSnapshot | null {
    const room = this.roomsByCode.get(code.toUpperCase());
    if (!room) return null;
    return { ...room.snapshot, serverTime: Date.now() };
  }

  public createRoom(params: {
    hostName: string;
    settings: AuctionSettings;
    datasetKey?: string;
  }): { snapshot: RoomStateSnapshot; participantId: string; participantToken: string } {
    const dataset = this.getDatasetByKey(params.datasetKey ?? 'ipl_2027_official');
    let code = generateRoomCode();
    while (this.roomsByCode.has(code)) {
      code = generateRoomCode();
    }

    const roomId = `room-${nanoid(10)}`;
    const hostId = `part-${nanoid(10)}`;
    const hostToken = nanoid(24);
    const now = Date.now();

    const host: RoomParticipant = {
      id: hostId,
      roomId,
      displayName: params.hostName.trim(),
      isHost: true,
      isSpectator: false,
      franchiseCode: null,
      connected: false,
      joinedAt: now,
      lastSeenAt: now,
    };

    const playersById = Object.fromEntries(dataset.auctionPlayers.map((p) => [p.id, p]));
    const pool: AuctionPoolItem[] = dataset.auctionPlayers.map((p, idx) => ({
      playerId: p.id,
      setNo: p.setNo,
      setCode: p.setCode,
      orderIndex: idx,
      status: 'pending',
      soldToFranchise: null,
      soldToParticipantId: null,
      soldPriceLakhs: null,
      isAccelerated: false,
    }));

    const snapshot: RoomStateSnapshot = {
      id: roomId,
      code,
      settings: params.settings,
      phase: 'waiting',
      phaseBeforePause: null,
      serverTime: now,
      timerEndsAt: null,
      pausedRemainingMs: null,
      phaseRevealEndsAt: null,
      currentSlotNo: null,
      currentPlayerId: null,
      currentBidLakhs: null,
      highestBidderParticipantId: null,
      highestBidderFranchise: null,
      passedParticipantIds: [],
      autoBidLimits: {},
      participants: [host],
      pool,
      slots: dataset.slots,
      playersById,
      currentPlayerBids: [],
      allBids: [],
      ledgers: {} as RoomStateSnapshot['ledgers'],
      retentionDeductions: { ...dataset.retentionDeductions },
      transactions: [],
      messages: [],
      datasetLabel: dataset.label,
      createdAt: now,
    };

    const room: InternalRoom = {
      snapshot,
      squadEntries: [],
      participantTokens: { [hostId]: hostToken },
      dataset,
      shuffledSlots: new Set(),
    };

    this.buildInitialSquadEntries(room);
    if (params.settings.includeRetainedPlayers) {
      for (const codeKey of FRANCHISE_CODES) {
        const retCount = room.squadEntries.filter((e) => e.franchiseCode === codeKey).length;
        const retSpent = room.squadEntries
          .filter((e) => e.franchiseCode === codeKey)
          .reduce((s, e) => s + e.priceLakhs, 0);
        const ded = params.settings.applyRetentionDeductions
          ? dataset.retentionDeductions[codeKey] ?? 0
          : 0;
        if (retCount > 0) {
          this.appendTransaction(room, {
            type: 'retention',
            franchiseCode: codeKey,
            playerId: null,
            playerName: null,
            amountLakhs: retSpent,
            description: `${codeKey} loaded ${retCount} retained players (${formatCrores(retSpent)})`,
          });
        }
        if (ded > 0) {
          this.appendTransaction(room, {
            type: 'retention_deduction',
            franchiseCode: codeKey,
            playerId: null,
            playerName: null,
            amountLakhs: ded,
            description: `${codeKey} official retention deduction (${formatCrores(ded)})`,
          });
        }
      }
    }

    this.appendSystemChat(room, `${host.displayName} created room "${params.settings.roomName}" (${code}).`);
    this.rebuildLedgers(room);
    this.roomsByCode.set(code, room);
    this.persist(room);

    return { snapshot: room.snapshot, participantId: hostId, participantToken: hostToken };
  }

  public joinRoom(params: {
    roomCode: string;
    displayName: string;
    asSpectator?: boolean;
    existingToken?: string;
  }): { snapshot: RoomStateSnapshot; participantId: string; participantToken: string } {
    const code = params.roomCode.toUpperCase().trim();
    const room = this.roomsByCode.get(code);
    if (!room) {
      throw new Error(`Room "${code}" not found`);
    }

    // Reconnect existing participant by token regardless of phase
    if (params.existingToken) {
      for (const [pid, tok] of Object.entries(room.participantTokens)) {
        if (tok === params.existingToken) {
          const existing = room.snapshot.participants.find((p) => p.id === pid);
          if (existing) {
            existing.lastSeenAt = Date.now();
            this.persist(room);
            return {
              snapshot: { ...room.snapshot, serverTime: Date.now() },
              participantId: existing.id,
              participantToken: tok,
            };
          }
        }
      }
    }

    const isSpectator = Boolean(params.asSpectator);
    const activePlayers = room.snapshot.participants.filter((p) => !p.isSpectator);

    if (!isSpectator && room.snapshot.phase !== 'waiting') {
      throw new Error('Auction has already started. You can join as a Spectator.');
    }

    if (!isSpectator && activePlayers.length >= room.snapshot.settings.maxParticipants) {
      throw new Error(`Room is full (${room.snapshot.settings.maxParticipants}/${room.snapshot.settings.maxParticipants} players). Join as Spectator instead.`);
    }

    const cleanName = params.displayName.trim();
    if (cleanName.length < 2 || cleanName.length > 30) {
      throw new Error('Display name must be between 2 and 30 characters');
    }

    const pid = `part-${nanoid(10)}`;
    const token = nanoid(24);
    const now = Date.now();
    const participant: RoomParticipant = {
      id: pid,
      roomId: room.snapshot.id,
      displayName: cleanName,
      isHost: false,
      isSpectator,
      franchiseCode: null,
      connected: false,
      joinedAt: now,
      lastSeenAt: now,
    };

    room.snapshot.participants.push(participant);
    room.participantTokens[pid] = token;
    this.appendSystemChat(
      room,
      `${cleanName} joined ${isSpectator ? 'as a Spectator' : 'the auction room'}.`
    );
    this.syncAndBroadcast(room, {
      event: 'ROOM_JOINED',
      message: `${cleanName} joined the room`,
    });

    return {
      snapshot: { ...room.snapshot, serverTime: Date.now() },
      participantId: pid,
      participantToken: token,
    };
  }

  public authenticateWs(
    roomCode: string,
    token: string
  ): { room: InternalRoom; participant: RoomParticipant } | null {
    const room = this.roomsByCode.get(roomCode.toUpperCase());
    if (!room) return null;
    for (const [pid, tok] of Object.entries(room.participantTokens)) {
      if (tok === token) {
        const participant = room.snapshot.participants.find((p) => p.id === pid);
        if (participant) {
          participant.connected = true;
          participant.lastSeenAt = Date.now();
          this.syncAndBroadcast(room);
          return { room, participant };
        }
      }
    }
    return null;
  }

  public markDisconnected(roomCode: string, participantId: string): void {
    const room = this.roomsByCode.get(roomCode.toUpperCase());
    if (!room) return;
    const p = room.snapshot.participants.find((item) => item.id === participantId);
    if (p) {
      p.connected = false;
      p.lastSeenAt = Date.now();
      this.syncAndBroadcast(room);
    }
  }

  public selectFranchise(
    roomCode: string,
    participantId: string,
    franchiseCode: FranchiseCode | null
  ): void {
    const room = this.requireRoom(roomCode);
    const participant = this.requireParticipant(room, participantId);

    if (room.snapshot.phase !== 'waiting') {
      throw new Error('Franchises are locked once the auction starts');
    }
    if (participant.isSpectator) {
      throw new Error('Spectators cannot select a franchise');
    }

    if (franchiseCode !== null) {
      const takenBy = room.snapshot.participants.find(
        (p) => !p.isSpectator && p.id !== participantId && p.franchiseCode === franchiseCode
      );
      if (takenBy) {
        throw new Error(`${franchiseCode} is already locked by ${takenBy.displayName}`);
      }
    }

    participant.franchiseCode = franchiseCode;
    this.appendSystemChat(
      room,
      franchiseCode
        ? `${participant.displayName} locked ${FRANCHISE_MAP[franchiseCode].name} (${franchiseCode}).`
        : `${participant.displayName} released their franchise.`
    );
    this.syncAndBroadcast(room);
  }

  public assignRandomTeams(roomCode: string, hostId: string): void {
    const room = this.requireRoom(roomCode);
    this.requireHost(room, hostId);
    if (room.snapshot.phase !== 'waiting') {
      throw new Error('Cannot reassign teams after auction starts');
    }

    const taken = new Set<FranchiseCode>();
    for (const p of room.snapshot.participants) {
      if (!p.isSpectator && p.franchiseCode) {
        taken.add(p.franchiseCode);
      }
    }

    const available = shuffleInPlace(FRANCHISE_CODES.filter((c) => !taken.has(c)));
    const needingTeam = room.snapshot.participants.filter(
      (p) => !p.isSpectator && p.franchiseCode === null
    );

    if (needingTeam.length === 0) {
      // Re-shuffle everyone if everyone already has one
      const allPool = shuffleInPlace([...FRANCHISE_CODES]);
      const players = room.snapshot.participants.filter((p) => !p.isSpectator);
      players.forEach((p, idx) => {
        p.franchiseCode = allPool[idx];
      });
    } else {
      needingTeam.forEach((p, idx) => {
        if (available[idx]) p.franchiseCode = available[idx];
      });
    }

    this.appendSystemChat(room, 'Host assigned franchises randomly.');
    this.syncAndBroadcast(room);
  }

  public kickParticipant(roomCode: string, hostId: string, targetParticipantId: string): void {
    const room = this.requireRoom(roomCode);
    this.requireHost(room, hostId);
    if (room.snapshot.phase !== 'waiting') {
      throw new Error('Cannot kick participants after the auction starts');
    }
    if (targetParticipantId === hostId) {
      throw new Error('Host cannot kick themselves');
    }

    const target = room.snapshot.participants.find((p) => p.id === targetParticipantId);
    if (!target) throw new Error('Participant not found');

    room.snapshot.participants = room.snapshot.participants.filter((p) => p.id !== targetParticipantId);
    delete room.participantTokens[targetParticipantId];
    this.appendSystemChat(room, `${target.displayName} was removed from the room by Host.`);
    this.syncAndBroadcast(room, {
      event: 'KICKED',
      message: `${target.displayName} was removed from the room`,
    });
  }

  public updateSettings(roomCode: string, hostId: string, newSettings: AuctionSettings): void {
    const room = this.requireRoom(roomCode);
    this.requireHost(room, hostId);
    if (room.snapshot.phase !== 'waiting') {
      throw new Error('Settings can only be edited before the auction starts');
    }

    const activeCount = room.snapshot.participants.filter((p) => !p.isSpectator).length;
    if (newSettings.maxParticipants < activeCount) {
      throw new Error(`Max participants (${newSettings.maxParticipants}) cannot be lower than current participants (${activeCount})`);
    }

    room.snapshot.settings = newSettings;
    this.buildInitialSquadEntries(room);
    this.appendSystemChat(room, 'Host updated room auction configuration.');
    this.syncAndBroadcast(room);
  }

  public startAuction(roomCode: string, hostId: string): void {
    const room = this.requireRoom(roomCode);
    this.requireHost(room, hostId);
    if (room.snapshot.phase !== 'waiting') {
      throw new Error('Auction has already started');
    }

    const players = room.snapshot.participants.filter((p) => !p.isSpectator);
    if (players.length < room.snapshot.settings.minParticipants) {
      throw new Error(`At least ${room.snapshot.settings.minParticipants} participants are required to start`);
    }

    const unassigned = players.filter((p) => !p.franchiseCode);
    if (unassigned.length > 0) {
      throw new Error(
        `All participants must select a franchise first (waiting on: ${unassigned.map((u) => u.displayName).join(', ')})`
      );
    }

    const firstSlot = this.findNextSlotWithPending(room, 0);
    if (!firstSlot) {
      throw new Error('No players available in auction pool');
    }

    this.beginSlotIntro(room, firstSlot.setNo, true);
  }

  private shuffleSlotOnce(room: InternalRoom, setNo: number): void {
    if (room.shuffledSlots.has(setNo)) return;
    room.shuffledSlots.add(setNo);

    const slotIndices: number[] = [];
    room.snapshot.pool.forEach((item, idx) => {
      if (item.setNo === setNo && item.status === 'pending') {
        slotIndices.push(idx);
      }
    });

    const slotItems = slotIndices.map((idx) => room.snapshot.pool[idx]);
    shuffleInPlace(slotItems);
    slotItems.forEach((item, i) => {
      item.orderIndex = i;
      room.snapshot.pool[slotIndices[i]] = item;
    });
  }

  private findNextSlotWithPending(room: InternalRoom, afterSetNo: number) {
    return room.snapshot.slots.find((slot) => {
      if (slot.setNo <= afterSetNo) return false;
      return room.snapshot.pool.some((p) => p.setNo === slot.setNo && p.status === 'pending' && !p.isAccelerated);
    });
  }

  private beginSlotIntro(room: InternalRoom, setNo: number, isInitialStart = false): void {
    this.shuffleSlotOnce(room, setNo);
    const slot = room.snapshot.slots.find((s) => s.setNo === setNo)!;

    room.snapshot.phase = 'slot_intro';
    room.snapshot.phaseBeforePause = null;
    room.snapshot.currentSlotNo = setNo;
    room.snapshot.currentPlayerId = null;
    room.snapshot.currentBidLakhs = null;
    room.snapshot.highestBidderParticipantId = null;
    room.snapshot.highestBidderFranchise = null;
    room.snapshot.currentPlayerBids = [];
    room.snapshot.passedParticipantIds = [];
    room.snapshot.autoBidLimits = {};
    room.snapshot.timerEndsAt = null;
    room.snapshot.phaseRevealEndsAt = Date.now() + SLOT_INTRO_MS;

    this.appendSystemChat(
      room,
      `LOT ${slot.setNo} (${slot.setCode}): ${slot.categoryName} — ${slot.playerCount} players.`
    );
    this.syncAndBroadcast(room, {
      event: isInitialStart ? 'AUCTION_STARTED' : 'SLOT_STARTED',
      message: `Lot ${slot.setNo}: ${slot.categoryName}`,
    });
  }

  public enterSlotNow(roomCode: string, hostId: string): void {
    const room = this.requireRoom(roomCode);
    this.requireHost(room, hostId);
    if (room.snapshot.phase !== 'slot_intro') return;
    this.revealNextPlayer(room);
  }

  private revealNextPlayer(room: InternalRoom): void {
    // Check accelerated pending players first if we are in accelerated mode (currentSlotNo === null)
    let nextItem: AuctionPoolItem | undefined;
    if (room.snapshot.currentSlotNo === null) {
      nextItem = room.snapshot.pool
        .filter((p) => p.isAccelerated && p.status === 'pending')
        .sort((a, b) => a.orderIndex - b.orderIndex)[0];
      if (!nextItem) {
        room.snapshot.phase = 'unsold_pool';
        room.snapshot.currentPlayerId = null;
        room.snapshot.timerEndsAt = null;
        room.snapshot.phaseRevealEndsAt = null;
        this.syncAndBroadcast(room);
        return;
      }
    } else {
      const slotNo = room.snapshot.currentSlotNo;
      nextItem = room.snapshot.pool
        .filter((p) => p.setNo === slotNo && p.status === 'pending' && !p.isAccelerated)
        .sort((a, b) => a.orderIndex - b.orderIndex)[0];

      if (!nextItem) {
        const nextSlot = this.findNextSlotWithPending(room, slotNo);
        if (nextSlot) {
          this.beginSlotIntro(room, nextSlot.setNo, false);
        } else {
          room.snapshot.phase = 'unsold_pool';
          room.snapshot.currentSlotNo = null;
          room.snapshot.currentPlayerId = null;
          room.snapshot.timerEndsAt = null;
          room.snapshot.phaseRevealEndsAt = null;
          this.appendSystemChat(
            room,
            'All 39 regular auction sets are complete! Host can reopen unsold/skipped players or end the auction.'
          );
          this.syncAndBroadcast(room);
        }
        return;
      }
    }

    const player = room.snapshot.playersById[nextItem.playerId];
    nextItem.status = 'active';

    room.snapshot.phase = 'bidding';
    room.snapshot.phaseBeforePause = null;
    room.snapshot.currentPlayerId = player.id;
    room.snapshot.currentBidLakhs = null;
    room.snapshot.highestBidderParticipantId = null;
    room.snapshot.highestBidderFranchise = null;
    room.snapshot.currentPlayerBids = [];
    room.snapshot.passedParticipantIds = [];
    room.snapshot.autoBidLimits = {};
    room.snapshot.phaseRevealEndsAt = null;
    room.snapshot.timerEndsAt = Date.now() + room.snapshot.settings.timerDurationSec * 1000;

    this.syncAndBroadcast(room, {
      event: 'PLAYER_REVEALED',
      message: `Now on the block: ${player.fullName} (Base ${formatCrores(player.basePriceLakhs)})`,
      playerName: player.fullName,
      amountLakhs: player.basePriceLakhs,
    });
  }

  public placeBid(
    roomCode: string,
    participantId: string,
    amountLakhs?: number,
    isAutoBid = false
  ): void {
    const room = this.requireRoom(roomCode);
    const participant = this.requireParticipant(room, participantId);

    // Check timer expiry before allowing bid
    if (
      room.snapshot.phase === 'bidding' &&
      room.snapshot.timerEndsAt !== null &&
      Date.now() > room.snapshot.timerEndsAt
    ) {
      throw new Error('Timer expired for this player');
    }

    const eligibility = evaluateBidEligibility({
      snapshot: room.snapshot,
      participant,
      proposedAmountLakhs: amountLakhs,
    });

    if (!eligibility.canBid || !eligibility.nextBidLakhs) {
      throw new Error(eligibility.reason ?? 'Illegal bid');
    }

    const bidAmount = amountLakhs ?? eligibility.nextBidLakhs;
    const player = room.snapshot.playersById[room.snapshot.currentPlayerId!];
    const franchiseCode = participant.franchiseCode!;

    const bidRecord: BidRecord = {
      id: `bid-${nanoid(10)}`,
      roomId: room.snapshot.id,
      playerId: player.id,
      participantId: participant.id,
      franchiseCode,
      bidderName: participant.displayName,
      amountLakhs: bidAmount,
      isAutoBid,
      timestamp: Date.now(),
    };

    room.snapshot.currentBidLakhs = bidAmount;
    room.snapshot.highestBidderParticipantId = participant.id;
    room.snapshot.highestBidderFranchise = franchiseCode;
    room.snapshot.currentPlayerBids.unshift(bidRecord);
    room.snapshot.allBids.unshift(bidRecord);
    room.snapshot.passedParticipantIds = room.snapshot.passedParticipantIds.filter((id) => id !== participant.id);
    room.snapshot.timerEndsAt = Date.now() + room.snapshot.settings.timerDurationSec * 1000;
    this.db.appendBidLog(bidRecord);

    // Resolve any eligible proxy auto-bidders safely
    this.resolveAutoBids(room);

    // Fast-forward timer if all other eligible teams passed
    this.checkAllPassedFastForward(room);

    const latestWinner = room.snapshot.highestBidderFranchise!;
    const latestAmount = room.snapshot.currentBidLakhs!;
    this.syncAndBroadcast(room, {
      event: 'BID_PLACED',
      message: `${latestWinner} bid ${formatCrores(latestAmount)} for ${player.fullName}`,
      franchiseCode: latestWinner,
      amountLakhs: latestAmount,
      playerName: player.fullName,
    });
  }

  private resolveAutoBids(room: InternalRoom): void {
    if (!room.snapshot.settings.autoBidEnabled) return;
    const playerId = room.snapshot.currentPlayerId;
    if (!playerId) return;
    const player = room.snapshot.playersById[playerId];
    if (!player) return;

    for (let step = 0; step < 60; step++) {
      const nextAmount = getNextValidBidLakhs(
        room.snapshot.currentBidLakhs,
        player.basePriceLakhs,
        room.snapshot.settings.incrementSlabs
      );

      // Find an eligible participant with autoBidLimit >= nextAmount who is NOT the current highest bidder
      const candidate = room.snapshot.participants.find((p) => {
        if (p.isSpectator || !p.franchiseCode) return false;
        if (p.id === room.snapshot.highestBidderParticipantId) return false;
        if (room.snapshot.passedParticipantIds.includes(p.id)) return false;
        const ceiling = room.snapshot.autoBidLimits[p.id];
        if (!ceiling || ceiling < nextAmount) return false;
        const check = evaluateBidEligibility({
          snapshot: room.snapshot,
          participant: p,
          proposedAmountLakhs: nextAmount,
        });
        return check.canBid;
      });

      if (!candidate) break;

      const bidRecord: BidRecord = {
        id: `bid-${nanoid(10)}`,
        roomId: room.snapshot.id,
        playerId: player.id,
        participantId: candidate.id,
        franchiseCode: candidate.franchiseCode!,
        bidderName: candidate.displayName,
        amountLakhs: nextAmount,
        isAutoBid: true,
        timestamp: Date.now(),
      };

      room.snapshot.currentBidLakhs = nextAmount;
      room.snapshot.highestBidderParticipantId = candidate.id;
      room.snapshot.highestBidderFranchise = candidate.franchiseCode!;
      room.snapshot.currentPlayerBids.unshift(bidRecord);
      room.snapshot.allBids.unshift(bidRecord);
      room.snapshot.timerEndsAt = Date.now() + room.snapshot.settings.timerDurationSec * 1000;
      this.db.appendBidLog(bidRecord);
    }
  }

  public setAutoBidLimit(roomCode: string, participantId: string, maxLakhs: number | null): void {
    const room = this.requireRoom(roomCode);
    const participant = this.requireParticipant(room, participantId);
    if (!room.snapshot.settings.autoBidEnabled) {
      throw new Error('Auto-bidding is disabled in room settings');
    }
    if (participant.isSpectator || !participant.franchiseCode) {
      throw new Error('Select a franchise to configure auto-bid');
    }
    if (room.snapshot.phase !== 'bidding' || !room.snapshot.currentPlayerId) {
      throw new Error('Auto-bid max can only be set during active player bidding');
    }

    if (maxLakhs === null || maxLakhs <= 0) {
      delete room.snapshot.autoBidLimits[participantId];
    } else {
      const ledger = room.snapshot.ledgers[participant.franchiseCode];
      if (maxLakhs > ledger.maxSafeBidLakhs) {
        throw new Error(`Max legal bid is ${formatCrores(ledger.maxSafeBidLakhs)}`);
      }
      room.snapshot.autoBidLimits[participantId] = Math.floor(maxLakhs);
      // Trigger auto-bid immediately if candidate isn't already leading
      this.resolveAutoBids(room);
    }
    this.syncAndBroadcast(room);
  }

  public passPlayer(roomCode: string, participantId: string): void {
    const room = this.requireRoom(roomCode);
    const participant = this.requireParticipant(room, participantId);
    if (room.snapshot.phase !== 'bidding' || !room.snapshot.currentPlayerId) return;
    if (participant.isSpectator || !participant.franchiseCode) return;
    if (room.snapshot.highestBidderParticipantId === participant.id) {
      throw new Error('You cannot pass while holding the highest bid');
    }

    if (!room.snapshot.passedParticipantIds.includes(participant.id)) {
      room.snapshot.passedParticipantIds.push(participant.id);
    }
    delete room.snapshot.autoBidLimits[participant.id];

    this.checkAllPassedFastForward(room);
    this.syncAndBroadcast(room);
  }

  private checkAllPassedFastForward(room: InternalRoom): void {
    if (room.snapshot.phase !== 'bidding' || !room.snapshot.currentPlayerId) return;

    const otherEligible = room.snapshot.participants.filter((p) => {
      if (p.isSpectator || !p.franchiseCode) return false;
      if (p.id === room.snapshot.highestBidderParticipantId) return false;
      if (room.snapshot.passedParticipantIds.includes(p.id)) return false;
      const check = evaluateBidEligibility({ snapshot: room.snapshot, participant: p });
      return check.canBid;
    });

    if (otherEligible.length === 0 && room.snapshot.timerEndsAt !== null) {
      // Everyone else who could legally bid has passed -> snap timer to 1.5s
      room.snapshot.timerEndsAt = Math.min(room.snapshot.timerEndsAt, Date.now() + 1500);
    }
  }

  public settleCurrentPlayer(room: InternalRoom): void {
    if (room.snapshot.phase !== 'bidding' || !room.snapshot.currentPlayerId) return;

    const playerId = room.snapshot.currentPlayerId;
    const player = room.snapshot.playersById[playerId];
    const poolItem = room.snapshot.pool.find((p) => p.playerId === playerId);
    if (!poolItem || poolItem.status === 'sold' || poolItem.status === 'unsold') return;

    const winningFranchise = room.snapshot.highestBidderFranchise;
    const winningParticipantId = room.snapshot.highestBidderParticipantId;
    const finalBidLakhs = room.snapshot.currentBidLakhs;

    if (winningFranchise && winningParticipantId && finalBidLakhs !== null) {
      const acqType = poolItem.isAccelerated ? 'accelerated' : 'auction';
      const txType = poolItem.isAccelerated ? 'accelerated_sale' : 'auction_sale';

      poolItem.status = 'sold';
      poolItem.soldToFranchise = winningFranchise;
      poolItem.soldToParticipantId = winningParticipantId;
      poolItem.soldPriceLakhs = finalBidLakhs;

      room.squadEntries.push({
        id: `sq-${player.id}`,
        playerId: player.id,
        fullName: player.fullName,
        franchiseCode: winningFranchise,
        isOverseas: player.isOverseas,
        country: player.country,
        role: player.specialism,
        priceLakhs: finalBidLakhs,
        acquisitionType: acqType,
        setCode: player.setCode,
        cuaStatus: player.cuaStatus,
        battingStyle: player.battingStyle,
        bowlingStyle: player.bowlingStyle,
        age: player.age,
        iplCaps: player.iplCaps,
        imageUrl: player.imageUrl ?? null,
        acquiredAt: Date.now(),
      });

      const desc = `${player.fullName} SOLD to ${winningFranchise} for ${formatCrores(finalBidLakhs)}.`;
      this.appendTransaction(room, {
        type: txType,
        franchiseCode: winningFranchise,
        playerId: player.id,
        playerName: player.fullName,
        amountLakhs: finalBidLakhs,
        description: desc,
      });
      this.appendSystemChat(room, desc);

      room.snapshot.phase = 'sold_reveal';
      room.snapshot.timerEndsAt = null;
      room.snapshot.phaseRevealEndsAt = Date.now() + SOLD_REVEAL_MS;

      this.syncAndBroadcast(room, {
        event: 'PLAYER_SOLD',
        message: desc,
        franchiseCode: winningFranchise,
        amountLakhs: finalBidLakhs,
        playerName: player.fullName,
      });
    } else {
      poolItem.status = 'unsold';
      const desc = `${player.fullName} went UNSOLD (Base ${formatCrores(player.basePriceLakhs)}).`;
      this.appendTransaction(room, {
        type: 'unsold',
        franchiseCode: null,
        playerId: player.id,
        playerName: player.fullName,
        amountLakhs: 0,
        description: desc,
      });
      this.appendSystemChat(room, desc);

      room.snapshot.phase = 'unsold_reveal';
      room.snapshot.timerEndsAt = null;
      room.snapshot.phaseRevealEndsAt = Date.now() + UNSOLD_REVEAL_MS;

      this.syncAndBroadcast(room, {
        event: 'PLAYER_UNSOLD',
        message: desc,
        playerName: player.fullName,
      });
    }
  }

  public pauseAuction(roomCode: string, hostId: string): void {
    const room = this.requireRoom(roomCode);
    this.requireHost(room, hostId);
    if (room.snapshot.phase !== 'bidding' && room.snapshot.phase !== 'slot_intro') {
      throw new Error('Can only pause during active bidding or slot intro');
    }

    const now = Date.now();
    room.snapshot.phaseBeforePause = room.snapshot.phase;
    room.snapshot.pausedRemainingMs =
      room.snapshot.phase === 'bidding' && room.snapshot.timerEndsAt
        ? Math.max(1000, room.snapshot.timerEndsAt - now)
        : SLOT_INTRO_MS;
    room.snapshot.phase = 'paused';
    room.snapshot.timerEndsAt = null;
    room.snapshot.phaseRevealEndsAt = null;

    this.appendSystemChat(room, 'Auction PAUSED by Host.');
    this.syncAndBroadcast(room, {
      event: 'AUCTION_PAUSED',
      message: 'Auction paused by Host',
    });
  }

  public resumeAuction(roomCode: string, hostId: string): void {
    const room = this.requireRoom(roomCode);
    this.requireHost(room, hostId);
    if (room.snapshot.phase !== 'paused') {
      throw new Error('Auction is not paused');
    }

    const restorePhase: AuctionPhase = room.snapshot.phaseBeforePause ?? 'bidding';
    const remaining = room.snapshot.pausedRemainingMs ?? room.snapshot.settings.timerDurationSec * 1000;
    const now = Date.now();

    room.snapshot.phase = restorePhase;
    room.snapshot.phaseBeforePause = null;
    room.snapshot.pausedRemainingMs = null;
    if (restorePhase === 'bidding') {
      room.snapshot.timerEndsAt = now + remaining;
    } else {
      room.snapshot.phaseRevealEndsAt = now + remaining;
    }

    this.appendSystemChat(room, 'Auction RESUMED by Host.');
    this.syncAndBroadcast(room, {
      event: 'AUCTION_RESUMED',
      message: 'Auction resumed by Host',
    });
  }

  public skipSlot(roomCode: string, hostId: string): void {
    const room = this.requireRoom(roomCode);
    this.requireHost(room, hostId);

    const slotNo = room.snapshot.currentSlotNo;
    if (slotNo === null) {
      throw new Error('No active slot to skip');
    }

    if (
      room.snapshot.phase !== 'slot_intro' &&
      room.snapshot.phase !== 'bidding' &&
      room.snapshot.phase !== 'paused'
    ) {
      throw new Error('Cannot skip slot right now');
    }

    // If current player already has an active valid bid, settle them cleanly first!
    if (
      room.snapshot.currentPlayerId &&
      room.snapshot.highestBidderFranchise &&
      room.snapshot.currentBidLakhs !== null
    ) {
      const currentPoolItem = room.snapshot.pool.find(
        (p) => p.playerId === room.snapshot.currentPlayerId
      );
      const player = room.snapshot.playersById[room.snapshot.currentPlayerId];
      if (currentPoolItem && player && currentPoolItem.status === 'active') {
        currentPoolItem.status = 'sold';
        currentPoolItem.soldToFranchise = room.snapshot.highestBidderFranchise;
        currentPoolItem.soldToParticipantId = room.snapshot.highestBidderParticipantId;
        currentPoolItem.soldPriceLakhs = room.snapshot.currentBidLakhs;
        room.squadEntries.push({
          id: `sq-${player.id}`,
          playerId: player.id,
          fullName: player.fullName,
          franchiseCode: room.snapshot.highestBidderFranchise,
          isOverseas: player.isOverseas,
          country: player.country,
          role: player.specialism,
          priceLakhs: room.snapshot.currentBidLakhs,
          acquisitionType: currentPoolItem.isAccelerated ? 'accelerated' : 'auction',
          setCode: player.setCode,
          cuaStatus: player.cuaStatus,
          battingStyle: player.battingStyle,
          bowlingStyle: player.bowlingStyle,
          age: player.age,
          iplCaps: player.iplCaps,
          imageUrl: player.imageUrl ?? null,
          acquiredAt: Date.now(),
        });
        this.appendTransaction(room, {
          type: 'auction_sale',
          franchiseCode: room.snapshot.highestBidderFranchise,
          playerId: player.id,
          playerName: player.fullName,
          amountLakhs: room.snapshot.currentBidLakhs,
          description: `${player.fullName} sold to ${room.snapshot.highestBidderFranchise} before slot skip.`,
        });
      }
    }

    let skippedCount = 0;
    for (const item of room.snapshot.pool) {
      if (item.setNo === slotNo && (item.status === 'pending' || item.status === 'active')) {
        item.status = 'skipped';
        skippedCount += 1;
      }
    }

    const slot = room.snapshot.slots.find((s) => s.setNo === slotNo);
    const desc = `Lot ${slotNo} (${slot?.categoryName ?? ''}) skipped by Host (${skippedCount} players moved to Skipped Pool).`;
    this.appendTransaction(room, {
      type: 'slot_skipped',
      franchiseCode: null,
      playerId: null,
      playerName: null,
      amountLakhs: skippedCount,
      description: desc,
    });
    this.appendSystemChat(room, desc);

    const nextSlot = this.findNextSlotWithPending(room, slotNo);
    if (nextSlot) {
      this.beginSlotIntro(room, nextSlot.setNo, false);
    } else {
      room.snapshot.phase = 'unsold_pool';
      room.snapshot.currentSlotNo = null;
      room.snapshot.currentPlayerId = null;
      room.snapshot.currentBidLakhs = null;
      room.snapshot.highestBidderParticipantId = null;
      room.snapshot.highestBidderFranchise = null;
      room.snapshot.timerEndsAt = null;
      room.snapshot.phaseRevealEndsAt = null;
      this.syncAndBroadcast(room, {
        event: 'SLOT_SKIPPED',
        message: desc,
      });
    }
  }

  public reopenPlayers(roomCode: string, hostId: string, playerIds: string[]): void {
    const room = this.requireRoom(roomCode);
    this.requireHost(room, hostId);
    if (room.snapshot.phase === 'waiting' || room.snapshot.phase === 'bidding') {
      throw new Error('Finish or pause active bidding before starting an accelerated round');
    }

    const targets = room.snapshot.pool.filter(
      (p) => playerIds.includes(p.playerId) && (p.status === 'unsold' || p.status === 'skipped')
    );
    if (targets.length === 0) {
      throw new Error('Select at least one unsold or skipped player to reopen');
    }

    shuffleInPlace(targets);
    targets.forEach((item, idx) => {
      item.status = 'pending';
      item.isAccelerated = true;
      item.orderIndex = idx;
    });

    room.snapshot.currentSlotNo = null; // null signals accelerated queue
    this.appendSystemChat(
      room,
      `ACCELERATED ROUND started by Host with ${targets.length} reopened player(s).`
    );
    this.revealNextPlayer(room);
    this.broadcast(room.snapshot.code, {
      event: 'ACCELERATED_STARTED',
      type: 'EVENT_ALERT',
      message: `Accelerated round started (${targets.length} players)`,
    });
  }

  public endAuction(roomCode: string, hostId: string): void {
    const room = this.requireRoom(roomCode);
    this.requireHost(room, hostId);

    // Mark remaining active unbid player as unsold if mid-bidding
    if (room.snapshot.phase === 'bidding' && room.snapshot.currentPlayerId) {
      const item = room.snapshot.pool.find((p) => p.playerId === room.snapshot.currentPlayerId);
      if (item && item.status === 'active') {
        item.status = room.snapshot.highestBidderFranchise ? 'sold' : 'unsold';
      }
    }

    room.snapshot.phase = 'completed';
    room.snapshot.phaseBeforePause = null;
    room.snapshot.currentPlayerId = null;
    room.snapshot.currentSlotNo = null;
    room.snapshot.timerEndsAt = null;
    room.snapshot.phaseRevealEndsAt = null;

    this.appendSystemChat(room, 'AUCTION COMPLETED! Final squad reports are now ready.');
    this.syncAndBroadcast(room, {
      event: 'AUCTION_COMPLETED',
      message: 'Auction completed! View final squad comparison & exports.',
    });
  }

  public sendChat(
    roomCode: string,
    participantId: string,
    kind: 'chat' | 'emoji',
    content: string
  ): void {
    const room = this.requireRoom(roomCode);
    const participant = this.requireParticipant(room, participantId);
    const clean = content.trim().slice(0, 400);
    if (!clean) return;

    const msg: RoomMessage = {
      id: `msg-${nanoid(10)}`,
      roomId: room.snapshot.id,
      senderId: participant.id,
      senderName: participant.displayName,
      franchiseCode: participant.franchiseCode,
      kind,
      content: clean,
      timestamp: Date.now(),
    };
    room.snapshot.messages.push(msg);
    if (room.snapshot.messages.length > 250) {
      room.snapshot.messages = room.snapshot.messages.slice(-250);
    }
    this.syncAndBroadcast(room);
  }

  public tick(now = Date.now()): void {
    for (const room of this.roomsByCode.values()) {
      const s = room.snapshot;
      if (s.phase === 'slot_intro' && s.phaseRevealEndsAt !== null && now >= s.phaseRevealEndsAt) {
        this.revealNextPlayer(room);
      } else if (s.phase === 'bidding' && s.timerEndsAt !== null && now >= s.timerEndsAt) {
        this.settleCurrentPlayer(room);
      } else if (
        (s.phase === 'sold_reveal' || s.phase === 'unsold_reveal') &&
        s.phaseRevealEndsAt !== null &&
        now >= s.phaseRevealEndsAt
      ) {
        this.revealNextPlayer(room);
      }
    }
  }

  private requireRoom(code: string): InternalRoom {
    const room = this.roomsByCode.get(code.toUpperCase());
    if (!room) throw new Error(`Room ${code} not found`);
    return room;
  }

  private requireParticipant(room: InternalRoom, participantId: string): RoomParticipant {
    const p = room.snapshot.participants.find((item) => item.id === participantId);
    if (!p) throw new Error('Participant not found in room');
    return p;
  }

  private requireHost(room: InternalRoom, participantId: string): RoomParticipant {
    const p = this.requireParticipant(room, participantId);
    if (!p.isHost) throw new Error('Only the room host can perform this action');
    return p;
  }
}
