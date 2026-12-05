import { FRANCHISE_CODES } from './franchises.js';
import type { FranchiseCode, RoomStateSnapshot, SquadPlayerEntry } from './types.js';

export interface AuctionAnalytics {
  mostExpensiveAuctionPlayer: SquadPlayerEntry | null;
  mostExpensiveOverallPlayer: SquadPlayerEntry | null;
  cheapestSoldPlayer: SquadPlayerEntry | null;
  mostExpensiveOverseasPlayer: SquadPlayerEntry | null;
  highestSpendingTeam: { franchiseCode: FranchiseCode; totalSpentLakhs: number } | null;
  mostEconomicalTeam: { franchiseCode: FranchiseCode; totalSpentLakhs: number; remainingPurseLakhs: number } | null;
  totalAuctionExpenditureLakhs: number;
  totalRetainedExpenditureLakhs: number;
  totalCombinedExpenditureLakhs: number;
  totalPlayersSold: number;
  totalPlayersUnsold: number;
  totalPlayersSkipped: number;
}

export function computeAuctionAnalytics(snapshot: RoomStateSnapshot): AuctionAnalytics {
  const allSquadEntries: SquadPlayerEntry[] = [];
  for (const code of FRANCHISE_CODES) {
    allSquadEntries.push(...(snapshot.ledgers[code]?.squad ?? []));
  }

  const auctionSold = allSquadEntries.filter(
    (p) => p.acquisitionType === 'auction' || p.acquisitionType === 'accelerated'
  );
  const auctionSoldSortedDesc = [...auctionSold].sort((a, b) => b.priceLakhs - a.priceLakhs);
  const overallSortedDesc = [...allSquadEntries].sort((a, b) => b.priceLakhs - a.priceLakhs);
  const auctionSoldSortedAsc = [...auctionSold].sort((a, b) => a.priceLakhs - b.priceLakhs);
  const overseasAuctionSortedDesc = auctionSold
    .filter((p) => p.isOverseas)
    .sort((a, b) => b.priceLakhs - a.priceLakhs);
  const overseasOverallSortedDesc = allSquadEntries
    .filter((p) => p.isOverseas)
    .sort((a, b) => b.priceLakhs - a.priceLakhs);

  const activeTeams = FRANCHISE_CODES.filter((code) => {
    const l = snapshot.ledgers[code];
    return l && (l.participantId !== null || l.totalSquadCount > 0);
  });

  let highestSpendingTeam: AuctionAnalytics['highestSpendingTeam'] = null;
  let mostEconomicalTeam: AuctionAnalytics['mostEconomicalTeam'] = null;

  for (const code of activeTeams) {
    const l = snapshot.ledgers[code];
    const totalSpent = l.retainedSpendLakhs + l.retentionDeductionLakhs + l.auctionSpendLakhs;
    if (!highestSpendingTeam || totalSpent > highestSpendingTeam.totalSpentLakhs) {
      highestSpendingTeam = { franchiseCode: code, totalSpentLakhs: totalSpent };
    }
    if (!mostEconomicalTeam || l.remainingPurseLakhs > mostEconomicalTeam.remainingPurseLakhs) {
      mostEconomicalTeam = {
        franchiseCode: code,
        totalSpentLakhs: totalSpent,
        remainingPurseLakhs: l.remainingPurseLakhs,
      };
    }
  }

  const totalAuctionExpenditureLakhs = auctionSold.reduce((sum, p) => sum + p.priceLakhs, 0);
  const totalRetainedExpenditureLakhs = FRANCHISE_CODES.reduce(
    (sum, code) =>
      sum +
      (snapshot.ledgers[code]?.retainedSpendLakhs ?? 0) +
      (snapshot.ledgers[code]?.retentionDeductionLakhs ?? 0),
    0
  );

  const totalPlayersSold = snapshot.pool.filter((p) => p.status === 'sold').length;
  const totalPlayersUnsold = snapshot.pool.filter((p) => p.status === 'unsold').length;
  const totalPlayersSkipped = snapshot.pool.filter((p) => p.status === 'skipped').length;

  return {
    mostExpensiveAuctionPlayer: auctionSoldSortedDesc[0] ?? null,
    mostExpensiveOverallPlayer: overallSortedDesc[0] ?? null,
    cheapestSoldPlayer: auctionSoldSortedAsc[0] ?? null,
    mostExpensiveOverseasPlayer: overseasAuctionSortedDesc[0] ?? overseasOverallSortedDesc[0] ?? null,
    highestSpendingTeam,
    mostEconomicalTeam,
    totalAuctionExpenditureLakhs,
    totalRetainedExpenditureLakhs,
    totalCombinedExpenditureLakhs: totalAuctionExpenditureLakhs + totalRetainedExpenditureLakhs,
    totalPlayersSold,
    totalPlayersUnsold,
    totalPlayersSkipped,
  };
}
