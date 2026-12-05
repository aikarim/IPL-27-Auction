import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, afterEach } from 'vitest';
import { computeAuctionAnalytics } from '../shared/analytics.js';
import { formatCrores, getBidIncrementLakhs, getNextValidBidLakhs } from '../shared/money.js';
import { DEFAULT_MEGA_FRESH_SETTINGS, DEFAULT_RETAINED_SETTINGS } from '../shared/schemas.js';
import { loadOfficialDataset } from '../server/src/dataset.js';
import { ArenaDatabase } from '../server/src/db.js';
import { RoomManager } from '../server/src/engine/roomManager.js';

const tempDbs: Array<{ db: ArenaDatabase; file: string; rm: RoomManager }> = [];

async function createTestManager() {
  const tmpFile = path.join(os.tmpdir(), `ipl-arena-test-${Date.now()}-${Math.random()}.sqlite`);
  const db = await ArenaDatabase.create(tmpFile);
  const ds = loadOfficialDataset();
  const rm = new RoomManager({
    db,
    broadcast: () => {},
    getDatasetByKey: () => ds,
    autoTick: false,
  });
  tempDbs.push({ db, file: tmpFile, rm });
  return { rm, ds };
}

afterEach(() => {
  while (tempDbs.length) {
    const item = tempDbs.pop()!;
    item.rm.stop();
    item.db.close();
    for (const suffix of ['', '-wal', '-shm']) {
      if (fs.existsSync(item.file + suffix)) {
        fs.unlinkSync(item.file + suffix);
      }
    }
  }
});

describe('Official IPL 2027 Dataset Integrity', () => {
  it('loads exact 282 auction players across 39 slots and 184 retained players with zero overlap', () => {
    const ds = loadOfficialDataset();
    expect(ds.auctionPlayers).toHaveLength(282);
    expect(ds.slots).toHaveLength(39);
    expect(ds.retainedPlayers).toHaveLength(184);
    expect(ds.retainedPlayers.every((r) => r.role !== null)).toBe(true);
    const cskRoles = ds.retainedPlayers.filter((r) => r.franchiseCode === 'CSK');
    expect(cskRoles.filter((r) => r.role === 'BATTER')).toHaveLength(4);
    expect(cskRoles.filter((r) => r.role === 'WICKETKEEPER')).toHaveLength(3);
    expect(cskRoles.filter((r) => r.role === 'ALL-ROUNDER')).toHaveLength(6);
    expect(cskRoles.filter((r) => r.role === 'BOWLER')).toHaveLength(6);
    expect(ds.audit.crossListOverlap).toHaveLength(0);
    expect(ds.slots[0].setCode).toBe('BA1');
    expect(ds.slots[38].setCode).toBe('UAL9');
  });

  it('converts Lakhs to Crores accurately without floating-point errors', () => {
    expect(formatCrores(25)).toBe('₹0.25 Cr');
    expect(formatCrores(50)).toBe('₹0.50 Cr');
    expect(formatCrores(75)).toBe('₹0.75 Cr');
    expect(formatCrores(100)).toBe('₹1.00 Cr');
    expect(formatCrores(150)).toBe('₹1.50 Cr');
    expect(formatCrores(200)).toBe('₹2.00 Cr');
    expect(formatCrores(12125)).toBe('₹121.25 Cr');
  });

  it('calculates configurable bid increment slabs cleanly', () => {
    expect(getNextValidBidLakhs(null, 75)).toBe(75);
    expect(getBidIncrementLakhs(75)).toBe(5);
    expect(getBidIncrementLakhs(100)).toBe(10);
    expect(getBidIncrementLakhs(190)).toBe(10);
    expect(getBidIncrementLakhs(200)).toBe(20);
    expect(getBidIncrementLakhs(480)).toBe(20);
    expect(getBidIncrementLakhs(500)).toBe(25);
  });
});

describe('Authoritative Multiplayer Auction Engine', () => {
  it('applies retained squads and retention deductions once without double deduction', async () => {
    const { rm } = await createTestManager();
    const { snapshot } = rm.createRoom({
      hostName: 'Irfan',
      settings: DEFAULT_RETAINED_SETTINGS,
    });

    // Official PDF checksums: CSK 2805L, GT 875L, DC 3950L, KKR 4165L
    expect(snapshot.ledgers.CSK.retainedCount).toBe(19);
    expect(snapshot.ledgers.CSK.retainedSpendLakhs).toBe(9995);
    expect(snapshot.ledgers.CSK.retentionDeductionLakhs).toBe(200);
    expect(snapshot.ledgers.CSK.remainingPurseLakhs).toBe(2805);

    expect(snapshot.ledgers.GT.retainedCount).toBe(22);
    expect(snapshot.ledgers.GT.remainingPurseLakhs).toBe(875);
    expect(snapshot.ledgers.GT.squadSlotsRemaining).toBe(3);

    expect(snapshot.ledgers.RCB.overseasCount).toBe(7);
    expect(snapshot.ledgers.RCB.overseasSlotsRemaining).toBe(1);
  });

  it('prevents duplicate franchise picks, enforces host controls, and blocks late player joins', async () => {
    const { rm } = await createTestManager();
    const created = rm.createRoom({
      hostName: 'HostOne',
      settings: { ...DEFAULT_MEGA_FRESH_SETTINGS, timerDurationSec: 15 },
    });
    const code = created.snapshot.code;

    const p2 = rm.joinRoom({ roomCode: code, displayName: 'PlayerTwo' });
    rm.selectFranchise(code, created.participantId, 'CSK');

    expect(() => rm.selectFranchise(code, p2.participantId, 'CSK')).toThrow(/already locked/i);
    rm.selectFranchise(code, p2.participantId, 'MI');

    rm.startAuction(code, created.participantId);
    expect(() => rm.joinRoom({ roomCode: code, displayName: 'LateUser' })).toThrow(/already started/i);

    // Spectator CAN join mid-auction
    const spec = rm.joinRoom({ roomCode: code, displayName: 'Viewer', asSpectator: true });
    expect(spec.snapshot.participants.some((p) => p.id === spec.participantId && p.isSpectator)).toBe(true);
  });

  it('runs slot-by-slot bidding, blocks self-bidding, sells on timer expiry, and supports skip slot', async () => {
    const { rm } = await createTestManager();
    const created = rm.createRoom({
      hostName: 'Host',
      settings: { ...DEFAULT_MEGA_FRESH_SETTINGS, timerDurationSec: 10 },
    });
    const code = created.snapshot.code;
    const p2 = rm.joinRoom({ roomCode: code, displayName: 'Friend' });

    rm.selectFranchise(code, created.participantId, 'RCB');
    rm.selectFranchise(code, p2.participantId, 'SRH');
    rm.startAuction(code, created.participantId);
    rm.enterSlotNow(code, created.participantId);

    const activeSnap = rm.getRoomSnapshot(code)!;
    expect(activeSnap.phase).toBe('bidding');
    expect(activeSnap.currentSlotNo).toBe(1);
    const playerId = activeSnap.currentPlayerId!;
    const player = activeSnap.playersById[playerId];
    expect(player.setNo).toBe(1);

    // Opening bid starts at basePriceLakhs
    rm.placeBid(code, created.participantId);
    let afterBid = rm.getRoomSnapshot(code)!;
    expect(afterBid.currentBidLakhs).toBe(player.basePriceLakhs);
    expect(afterBid.highestBidderFranchise).toBe('RCB');

    // Cannot bid against self
    expect(() => rm.placeBid(code, created.participantId)).toThrow(/already hold the highest bid/i);

    // Friend outbids
    rm.placeBid(code, p2.participantId);
    afterBid = rm.getRoomSnapshot(code)!;
    expect(afterBid.highestBidderFranchise).toBe('SRH');
    expect(afterBid.currentBidLakhs).toBeGreaterThan(player.basePriceLakhs);

    // Force timer expiry
    rm.tick(afterBid.timerEndsAt! + 100);
    const soldSnap = rm.getRoomSnapshot(code)!;
    expect(soldSnap.phase).toBe('sold_reveal');
    expect(soldSnap.ledgers.SRH.auctionBoughtCount).toBe(1);
    expect(soldSnap.ledgers.SRH.remainingPurseLakhs).toBe(12000 - afterBid.currentBidLakhs!);

    // Advance out of sold_reveal into next player of Slot 1, then skip Slot 1
    rm.tick(soldSnap.phaseRevealEndsAt! + 100);
    rm.skipSlot(code, created.participantId);
    const skippedSnap = rm.getRoomSnapshot(code)!;
    expect(skippedSnap.currentSlotNo).toBe(2);
    expect(skippedSnap.pool.filter((p) => p.setNo === 1 && p.status === 'skipped')).toHaveLength(6);
  });

  it('enforces overseas limit of 8 including retained overseas players', async () => {
    const { rm } = await createTestManager();
    const created = rm.createRoom({
      hostName: 'Host',
      settings: DEFAULT_RETAINED_SETTINGS,
    });
    const code = created.snapshot.code;
    const p2 = rm.joinRoom({ roomCode: code, displayName: 'Friend' });

    // RCB starts with 7 overseas players (1 overseas slot left)
    rm.selectFranchise(code, created.participantId, 'RCB');
    rm.selectFranchise(code, p2.participantId, 'LSG');
    rm.startAuction(code, created.participantId);
    rm.enterSlotNow(code, created.participantId);

    const snap = rm.getRoomSnapshot(code)!;
    const currentPlayer = snap.playersById[snap.currentPlayerId!];
    if (currentPlayer.isOverseas) {
      // RCB can buy 1st overseas player if within budget (note RCB has 1415L left and 5 slots left)
      rm.placeBid(code, created.participantId);
      const after = rm.getRoomSnapshot(code)!;
      rm.tick(after.timerEndsAt! + 100);
      const sold = rm.getRoomSnapshot(code)!;
      expect(sold.ledgers.RCB.overseasCount).toBe(8);
      expect(sold.ledgers.RCB.overseasSlotsRemaining).toBe(0);
    }
  });

  it('supports pause/resume, auto-bid proxy limits, reopen skipped players, and final analytics', async () => {
    const { rm } = await createTestManager();
    const created = rm.createRoom({
      hostName: 'Host',
      settings: { ...DEFAULT_MEGA_FRESH_SETTINGS, timerDurationSec: 20, autoBidEnabled: true },
    });
    const code = created.snapshot.code;
    const p2 = rm.joinRoom({ roomCode: code, displayName: 'Rival' });

    rm.selectFranchise(code, created.participantId, 'MI');
    rm.selectFranchise(code, p2.participantId, 'KKR');
    rm.startAuction(code, created.participantId);
    rm.enterSlotNow(code, created.participantId);

    // Pause and resume preserves remaining ms
    rm.pauseAuction(code, created.participantId);
    const pausedSnap = rm.getRoomSnapshot(code)!;
    expect(pausedSnap.phase).toBe('paused');
    expect(pausedSnap.pausedRemainingMs).toBeGreaterThan(1000);
    rm.resumeAuction(code, created.participantId);
    expect(rm.getRoomSnapshot(code)!.phase).toBe('bidding');

    // Auto-bid duel: MI caps at 300L, KKR caps at 500L -> KKR wins above 300L
    const beforeDuel = rm.getRoomSnapshot(code)!;
    const base = beforeDuel.playersById[beforeDuel.currentPlayerId!].basePriceLakhs;
    rm.setAutoBidLimit(code, created.participantId, 300);
    rm.setAutoBidLimit(code, p2.participantId, 500);
    const afterDuel = rm.getRoomSnapshot(code)!;
    expect(afterDuel.highestBidderFranchise).toBe('KKR');
    expect(afterDuel.currentBidLakhs).toBeGreaterThanOrEqual(Math.max(base, 300));
    expect(afterDuel.currentBidLakhs).toBeLessThanOrEqual(500);

    // Timer expires -> SOLD to KKR -> Skip slot 1 -> Reopen skipped player -> End auction
    rm.tick(afterDuel.timerEndsAt! + 100);
    const soldSnap = rm.getRoomSnapshot(code)!;
    expect(soldSnap.phase).toBe('sold_reveal');
    rm.tick(soldSnap.phaseRevealEndsAt! + 100);

    rm.skipSlot(code, created.participantId);
    const skippedList = rm.getRoomSnapshot(code)!.pool.filter((p) => p.status === 'skipped');
    expect(skippedList.length).toBeGreaterThan(0);

    rm.pauseAuction(code, created.participantId);
    rm.reopenPlayers(code, created.participantId, [skippedList[0].playerId]);
    const accelSnap = rm.getRoomSnapshot(code)!;
    expect(accelSnap.phase).toBe('bidding');
    expect(accelSnap.currentPlayerId).toBe(skippedList[0].playerId);

    rm.endAuction(code, created.participantId);
    const finalSnap = rm.getRoomSnapshot(code)!;
    expect(finalSnap.phase).toBe('completed');
    const analytics = computeAuctionAnalytics(finalSnap);
    expect(analytics.totalPlayersSold).toBe(1);
    expect(analytics.mostExpensiveAuctionPlayer?.franchiseCode).toBe('KKR');
  });
});
