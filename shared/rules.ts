import { FRANCHISE_CODES } from './franchises.js';
import { formatCrores, getNextValidBidLakhs } from './money.js';
import type {
  AuctionPlayerRecord,
  AuctionSettings,
  BidEligibilityResult,
  FranchiseCode,
  RoomParticipant,
  RoomStateSnapshot,
  SquadPlayerEntry,
  TeamLedger,
} from './types.js';

export const MIN_PLAYER_RESERVE_LAKHS = 30; // Lowest reserve price in IPL 2027 dataset (₹0.30 Cr)

export function computeMaxSafeBidLakhs(
  remainingPurseLakhs: number,
  totalSquadCount: number,
  settings: AuctionSettings
): number {
  if (totalSquadCount >= settings.maxSquadSize) return 0;
  if (!settings.reserveMinSquadBudget) return Math.max(0, remainingPurseLakhs);

  const slotsAfterThisBuy = Math.max(0, settings.minSquadSize - (totalSquadCount + 1));
  const reservedLakhs = slotsAfterThisBuy * MIN_PLAYER_RESERVE_LAKHS;
  return Math.max(0, remainingPurseLakhs - reservedLakhs);
}

export function buildTeamLedgers(params: {
  settings: AuctionSettings;
  participants: RoomParticipant[];
  squadEntries: SquadPlayerEntry[];
  retentionDeductions: Record<FranchiseCode, number>;
}): Record<FranchiseCode, TeamLedger> {
  const { settings, participants, squadEntries, retentionDeductions } = params;
  const participantByTeam = new Map<FranchiseCode, RoomParticipant>();
  for (const p of participants) {
    if (p.franchiseCode && !p.isSpectator) {
      participantByTeam.set(p.franchiseCode, p);
    }
  }

  const ledgers = {} as Record<FranchiseCode, TeamLedger>;
  for (const code of FRANCHISE_CODES) {
    const owner = participantByTeam.get(code) ?? null;
    const teamSquad = squadEntries.filter((e) => e.franchiseCode === code);
    const retainedEntries = teamSquad.filter(
      (e) => e.acquisitionType === 'retained' || e.acquisitionType === 'traded'
    );
    const auctionEntries = teamSquad.filter(
      (e) => e.acquisitionType === 'auction' || e.acquisitionType === 'accelerated'
    );

    const retainedSpendLakhs = retainedEntries.reduce((acc, e) => acc + e.priceLakhs, 0);
    const auctionSpendLakhs = auctionEntries.reduce((acc, e) => acc + e.priceLakhs, 0);
    const dedLakhs =
      settings.includeRetainedPlayers && settings.applyRetentionDeductions
        ? retentionDeductions[code] ?? 0
        : 0;
    const remainingPurseLakhs =
      settings.startingPurseLakhs - retainedSpendLakhs - dedLakhs - auctionSpendLakhs;

    const overseasCount = teamSquad.filter((e) => e.isOverseas).length;
    const totalSquadCount = teamSquad.length;
    const indianCount = totalSquadCount - overseasCount;

    ledgers[code] = {
      franchiseCode: code,
      participantId: owner?.id ?? null,
      ownerName: owner?.displayName ?? null,
      startingPurseLakhs: settings.startingPurseLakhs,
      retainedSpendLakhs,
      retentionDeductionLakhs: dedLakhs,
      auctionSpendLakhs,
      remainingPurseLakhs,
      retainedCount: retainedEntries.length,
      auctionBoughtCount: auctionEntries.length,
      totalSquadCount,
      indianCount,
      overseasCount,
      squadSlotsRemaining: Math.max(0, settings.maxSquadSize - totalSquadCount),
      overseasSlotsRemaining: Math.max(0, settings.maxOverseas - overseasCount),
      minSquadRemaining: Math.max(0, settings.minSquadSize - totalSquadCount),
      maxSafeBidLakhs: computeMaxSafeBidLakhs(remainingPurseLakhs, totalSquadCount, settings),
      squad: teamSquad,
    };
  }

  return ledgers;
}

export function evaluateBidEligibility(params: {
  snapshot: Pick<
    RoomStateSnapshot,
    | 'phase'
    | 'settings'
    | 'currentPlayerId'
    | 'currentBidLakhs'
    | 'highestBidderParticipantId'
    | 'ledgers'
    | 'playersById'
    | 'pool'
  >;
  participant: RoomParticipant | null | undefined;
  proposedAmountLakhs?: number;
}): BidEligibilityResult {
  const { snapshot, participant, proposedAmountLakhs } = params;
  const { settings } = snapshot;

  if (!participant) {
    return { canBid: false, reason: 'Join the room to bid', nextBidLakhs: null, maxSafeBidLakhs: 0 };
  }
  if (participant.isSpectator) {
    return { canBid: false, reason: 'Spectators cannot bid', nextBidLakhs: null, maxSafeBidLakhs: 0 };
  }
  if (!participant.franchiseCode) {
    return { canBid: false, reason: 'Select an IPL franchise first', nextBidLakhs: null, maxSafeBidLakhs: 0 };
  }

  const ledger = snapshot.ledgers[participant.franchiseCode];
  if (!ledger) {
    return { canBid: false, reason: 'Franchise ledger unavailable', nextBidLakhs: null, maxSafeBidLakhs: 0 };
  }

  if (snapshot.phase !== 'bidding' || !snapshot.currentPlayerId) {
    return {
      canBid: false,
      reason: snapshot.phase === 'paused' ? 'Auction is paused' : 'Bidding is not active',
      nextBidLakhs: null,
      maxSafeBidLakhs: ledger.maxSafeBidLakhs,
    };
  }

  const player: AuctionPlayerRecord | undefined = snapshot.playersById[snapshot.currentPlayerId];
  if (!player) {
    return { canBid: false, reason: 'Player record not found', nextBidLakhs: null, maxSafeBidLakhs: ledger.maxSafeBidLakhs };
  }

  const poolItem = snapshot.pool.find((p) => p.playerId === player.id);
  if (poolItem && poolItem.soldToFranchise !== null) {
    return { canBid: false, reason: 'Player already sold', nextBidLakhs: null, maxSafeBidLakhs: ledger.maxSafeBidLakhs };
  }

  if (snapshot.highestBidderParticipantId === participant.id) {
    return {
      canBid: false,
      reason: 'You already hold the highest bid',
      nextBidLakhs: null,
      maxSafeBidLakhs: ledger.maxSafeBidLakhs,
    };
  }

  if (ledger.squadSlotsRemaining <= 0) {
    return {
      canBid: false,
      reason: `Squad full (${settings.maxSquadSize}/${settings.maxSquadSize})`,
      nextBidLakhs: null,
      maxSafeBidLakhs: ledger.maxSafeBidLakhs,
    };
  }

  if (player.isOverseas && ledger.overseasSlotsRemaining <= 0) {
    return {
      canBid: false,
      reason: `Overseas limit reached (${settings.maxOverseas}/${settings.maxOverseas})`,
      nextBidLakhs: null,
      maxSafeBidLakhs: ledger.maxSafeBidLakhs,
    };
  }

  const minNextBid = getNextValidBidLakhs(
    snapshot.currentBidLakhs,
    player.basePriceLakhs,
    settings.incrementSlabs
  );
  const targetBid = proposedAmountLakhs ?? minNextBid;

  if (targetBid < minNextBid) {
    return {
      canBid: false,
      reason: `Minimum valid bid is ${formatCrores(minNextBid)}`,
      nextBidLakhs: minNextBid,
      maxSafeBidLakhs: ledger.maxSafeBidLakhs,
    };
  }

  if (targetBid > ledger.remainingPurseLakhs) {
    return {
      canBid: false,
      reason: `Insufficient purse (${formatCrores(ledger.remainingPurseLakhs)} left)`,
      nextBidLakhs: minNextBid,
      maxSafeBidLakhs: ledger.maxSafeBidLakhs,
    };
  }

  if (targetBid > ledger.maxSafeBidLakhs) {
    return {
      canBid: false,
      reason: `Must keep budget for min ${settings.minSquadSize} squad (max bid ${formatCrores(ledger.maxSafeBidLakhs)})`,
      nextBidLakhs: minNextBid,
      maxSafeBidLakhs: ledger.maxSafeBidLakhs,
    };
  }

  return {
    canBid: true,
    reason: null,
    nextBidLakhs: minNextBid,
    maxSafeBidLakhs: ledger.maxSafeBidLakhs,
  };
}
