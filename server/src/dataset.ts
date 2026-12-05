import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AuctionPlayerRecord,
  DatasetAudit,
  FranchiseCode,
  PlayerSlot,
  RetainedPlayerRecord,
} from '../../shared/types.js';
import { FRANCHISE_CODES } from '../../shared/franchises.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function resolveProjectRoot(): string {
  const candidates = [
    path.resolve(__dirname, '..', '..'),
    path.resolve(__dirname, '..', '..', '..'),
    process.cwd(),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'data', 'ipl2027', 'player_slots.json'))) {
      return dir;
    }
  }
  return process.cwd();
}

const PROJECT_ROOT = resolveProjectRoot();
const OFFICIAL_DATA_DIR = path.join(PROJECT_ROOT, 'data', 'ipl2027');

export interface DatasetBundle {
  key: string;
  label: string;
  slots: PlayerSlot[];
  auctionPlayers: AuctionPlayerRecord[];
  retainedPlayers: RetainedPlayerRecord[];
  retentionDeductions: Record<FranchiseCode, number>;
  audit: DatasetAudit;
}

let cachedOfficialDataset: DatasetBundle | null = null;

export function loadOfficialDataset(): DatasetBundle {
  if (cachedOfficialDataset) return cachedOfficialDataset;

  const slots = JSON.parse(
    fs.readFileSync(path.join(OFFICIAL_DATA_DIR, 'player_slots.json'), 'utf-8')
  ) as PlayerSlot[];
  const auctionPlayers = JSON.parse(
    fs.readFileSync(path.join(OFFICIAL_DATA_DIR, 'auction_players.json'), 'utf-8')
  ) as AuctionPlayerRecord[];
  const retainedPlayers = JSON.parse(
    fs.readFileSync(path.join(OFFICIAL_DATA_DIR, 'retained_players.json'), 'utf-8')
  ) as RetainedPlayerRecord[];
  const audit = JSON.parse(
    fs.readFileSync(path.join(OFFICIAL_DATA_DIR, 'dataset_audit.json'), 'utf-8')
  ) as DatasetAudit;

  const retentionDeductions = {} as Record<FranchiseCode, number>;
  for (const code of FRANCHISE_CODES) {
    retentionDeductions[code] = audit.teamSummaries[code]?.retentionDeductionLakhs ?? 0;
  }

  cachedOfficialDataset = {
    key: 'ipl_2027_official',
    label: 'TATA IPL 2027 Official List (3 Dec)',
    slots,
    auctionPlayers,
    retainedPlayers,
    retentionDeductions,
    audit,
  };

  return cachedOfficialDataset;
}

export function buildSlotsFromPlayers(
  players: AuctionPlayerRecord[],
  existingSlotNames?: Record<number, string>
): PlayerSlot[] {
  const map = new Map<number, PlayerSlot>();
  for (const p of players) {
    const prev = map.get(p.setNo);
    if (!prev) {
      map.set(p.setNo, {
        setNo: p.setNo,
        setCode: p.setCode,
        categoryName: existingSlotNames?.[p.setNo] ?? `Set ${p.setNo} (${p.setCode})`,
        playerCount: 1,
      });
    } else {
      prev.playerCount += 1;
    }
  }
  return Array.from(map.values()).sort((a, b) => a.setNo - b.setNo);
}
