import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database } from 'sql.js';
import type { RoomStateSnapshot } from '../../shared/types.js';
import type { DatasetBundle } from './dataset.js';

export interface StoredRoomRow {
  id: string;
  code: string;
  snapshot_json: string;
  participant_tokens_json: string;
  updated_at: number;
}

export class ArenaDatabase {
  private db: Database;
  private dbPath: string;
  private flushTimer: NodeJS.Timeout | null = null;
  private closed = false;

  private constructor(db: Database, dbPath: string) {
    this.db = db;
    this.dbPath = dbPath;
    this.initSchema();
  }

  public static async create(dbPath: string): Promise<ArenaDatabase> {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const SQL = await initSqlJs();
    const existing = fs.existsSync(dbPath) ? fs.readFileSync(dbPath) : null;
    const db = existing ? new SQL.Database(existing) : new SQL.Database();
    return new ArenaDatabase(db, dbPath);
  }

  private initSchema(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS custom_datasets (
        key TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        bundle_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY,
        code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        is_public INTEGER NOT NULL,
        phase TEXT NOT NULL,
        snapshot_json TEXT NOT NULL,
        participant_tokens_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bids_log (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        player_id TEXT NOT NULL,
        participant_id TEXT NOT NULL,
        franchise_code TEXT NOT NULL,
        amount_lakhs INTEGER NOT NULL,
        is_auto_bid INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS transactions_log (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        tx_type TEXT NOT NULL,
        franchise_code TEXT,
        player_id TEXT,
        amount_lakhs INTEGER NOT NULL DEFAULT 0,
        description TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);
    this.persistToDiskImmediate();
  }

  private schedulePersist(): void {
    if (this.closed || this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.persistToDiskImmediate();
    }, 150);
  }

  private persistToDiskImmediate(): void {
    if (this.closed) return;
    try {
      const data = this.db.export();
      const tmp = `${this.dbPath}.tmp`;
      fs.writeFileSync(tmp, Buffer.from(data));
      fs.renameSync(tmp, this.dbPath);
    } catch {
      // Ignore transient disk write errors during teardown
    }
  }

  saveDataset(bundle: DatasetBundle): void {
    this.db.run(
      `INSERT INTO custom_datasets (key, label, bundle_json, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         label = excluded.label,
         bundle_json = excluded.bundle_json`,
      [bundle.key, bundle.label, JSON.stringify(bundle), Date.now()]
    );
    this.persistToDiskImmediate();
  }

  getDataset(key: string): DatasetBundle | null {
    const stmt = this.db.prepare('SELECT bundle_json FROM custom_datasets WHERE key = ?');
    stmt.bind([key]);
    if (!stmt.step()) {
      stmt.free();
      return null;
    }
    const row = stmt.getAsObject() as { bundle_json?: string };
    stmt.free();
    return row.bundle_json ? (JSON.parse(row.bundle_json) as DatasetBundle) : null;
  }

  listCustomDatasets(): Array<{
    key: string;
    label: string;
    auctionCount: number;
    retainedCount: number;
    createdAt: number;
  }> {
    const stmt = this.db.prepare(
      'SELECT key, label, bundle_json, created_at FROM custom_datasets ORDER BY created_at DESC'
    );
    const out: Array<{
      key: string;
      label: string;
      auctionCount: number;
      retainedCount: number;
      createdAt: number;
    }> = [];
    while (stmt.step()) {
      const r = stmt.getAsObject() as {
        key: string;
        label: string;
        bundle_json: string;
        created_at: number;
      };
      const parsed = JSON.parse(r.bundle_json) as DatasetBundle;
      out.push({
        key: r.key,
        label: r.label,
        auctionCount: parsed.auctionPlayers.length,
        retainedCount: parsed.retainedPlayers.length,
        createdAt: Number(r.created_at),
      });
    }
    stmt.free();
    return out;
  }

  saveRoom(snapshot: RoomStateSnapshot, tokensMap: Record<string, string>): void {
    const now = Date.now();
    this.db.run(
      `INSERT INTO rooms (id, code, name, is_public, phase, snapshot_json, participant_tokens_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         is_public = excluded.is_public,
         phase = excluded.phase,
         snapshot_json = excluded.snapshot_json,
         participant_tokens_json = excluded.participant_tokens_json,
         updated_at = excluded.updated_at`,
      [
        snapshot.id,
        snapshot.code,
        snapshot.settings.roomName,
        snapshot.settings.isPublic ? 1 : 0,
        snapshot.phase,
        JSON.stringify(snapshot),
        JSON.stringify(tokensMap),
        snapshot.createdAt,
        now,
      ]
    );
    this.schedulePersist();
  }

  loadAllRooms(): StoredRoomRow[] {
    const stmt = this.db.prepare(
      'SELECT id, code, snapshot_json, participant_tokens_json, updated_at FROM rooms ORDER BY updated_at DESC'
    );
    const rows: StoredRoomRow[] = [];
    while (stmt.step()) {
      const r = stmt.getAsObject() as unknown as StoredRoomRow;
      rows.push({
        id: String(r.id),
        code: String(r.code),
        snapshot_json: String(r.snapshot_json),
        participant_tokens_json: String(r.participant_tokens_json),
        updated_at: Number(r.updated_at),
      });
    }
    stmt.free();
    return rows;
  }

  appendBidLog(bid: {
    id: string;
    roomId: string;
    playerId: string;
    participantId: string;
    franchiseCode: string;
    amountLakhs: number;
    isAutoBid: boolean;
    timestamp: number;
  }): void {
    this.db.run(
      `INSERT OR IGNORE INTO bids_log (id, room_id, player_id, participant_id, franchise_code, amount_lakhs, is_auto_bid, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bid.id,
        bid.roomId,
        bid.playerId,
        bid.participantId,
        bid.franchiseCode,
        bid.amountLakhs,
        bid.isAutoBid ? 1 : 0,
        bid.timestamp,
      ]
    );
    this.schedulePersist();
  }

  appendTransactionLog(tx: {
    id: string;
    roomId: string;
    type: string;
    franchiseCode: string | null;
    playerId: string | null;
    amountLakhs: number;
    description: string;
    timestamp: number;
  }): void {
    this.db.run(
      `INSERT OR IGNORE INTO transactions_log (id, room_id, tx_type, franchise_code, player_id, amount_lakhs, description, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [tx.id, tx.roomId, tx.type, tx.franchiseCode, tx.playerId, tx.amountLakhs, tx.description, tx.timestamp]
    );
    this.schedulePersist();
  }

  close(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.persistToDiskImmediate();
    this.closed = true;
    this.db.close();
  }
}
