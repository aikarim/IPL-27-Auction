import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import {
  auctionSettingsSchema,
  importedAuctionPlayerSchema,
  importedRetainedPlayerSchema,
} from '../../shared/schemas.js';
import { FRANCHISE_CODES } from '../../shared/franchises.js';
import { formatCrores } from '../../shared/money.js';
import type { ClientWsMessage, ServerWsMessage } from '../../shared/protocol.js';
import type {
  AuctionPlayerRecord,
  FranchiseCode,
  RetainedPlayerRecord,
} from '../../shared/types.js';
import {
  buildSlotsFromPlayers,
  loadOfficialDataset,
  resolveProjectRoot,
  type DatasetBundle,
} from './dataset.js';
import { ArenaDatabase } from './db.js';
import { RoomManager } from './engine/roomManager.js';

const PROJECT_ROOT = resolveProjectRoot();
const PORT = Number(process.env.PORT || 3001);
const DB_PATH = process.env.DB_PATH || path.join(PROJECT_ROOT, 'data', 'arena.sqlite');

const db = await ArenaDatabase.create(DB_PATH);
const officialDataset = loadOfficialDataset();

function getDatasetByKey(key: string): DatasetBundle {
  if (key === 'ipl_2027_official') return officialDataset;
  const custom = db.getDataset(key);
  if (custom) return custom;
  return officialDataset;
}

// Track WebSocket connections per room
const roomSockets = new Map<string, Set<{ ws: WebSocket; participantId: string }>>();

function broadcastToRoom(roomCode: string, payload: ServerWsMessage): void {
  const clients = roomSockets.get(roomCode.toUpperCase());
  if (!clients) return;
  const raw = JSON.stringify(payload);
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(raw);
    }
  }
}

const roomManager = new RoomManager({
  db,
  broadcast: broadcastToRoom,
  getDatasetByKey,
});

const app = express();
app.use(cors());
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    serverTime: Date.now(),
    officialPlayers: officialDataset.auctionPlayers.length,
    officialRetained: officialDataset.retainedPlayers.length,
    officialSlots: officialDataset.slots.length,
  });
});

app.get('/api/datasets/official', (_req, res) => {
  res.json({
    key: officialDataset.key,
    label: officialDataset.label,
    slots: officialDataset.slots,
    auctionPlayers: officialDataset.auctionPlayers,
    retainedPlayers: officialDataset.retainedPlayers,
    retentionDeductions: officialDataset.retentionDeductions,
    audit: officialDataset.audit,
    customDatasets: db.listCustomDatasets(),
  });
});

app.get('/api/datasets/:key', (req, res) => {
  const ds = getDatasetByKey(req.params.key);
  res.json(ds);
});

const importDatasetPayloadSchema = z.object({
  label: z.string().trim().min(2).max(60),
  auctionPlayers: z.array(importedAuctionPlayerSchema).min(1),
  retainedPlayers: z.array(importedRetainedPlayerSchema).optional().default([]),
  slotCategoryNames: z.record(z.string()).optional(),
});

app.post('/api/datasets/import', (req, res) => {
  try {
    const parsed = importDatasetPayloadSchema.parse(req.body);
    const warnings: string[] = [];

    // Validate duplicate srNo or fullName
    const seenNames = new Set<string>();
    const seenSrNos = new Set<number>();
    const duplicateNames: string[] = [];
    const normalizedPlayers: AuctionPlayerRecord[] = parsed.auctionPlayers.map((p) => {
      const fullName = (p.fullName || `${p.firstName} ${p.surname}`.trim()).trim();
      const lower = fullName.toLowerCase();
      if (seenNames.has(lower)) {
        duplicateNames.push(fullName);
      }
      seenNames.add(lower);
      if (seenSrNos.has(p.srNo)) {
        warnings.push(`Duplicate srNo ${p.srNo} (${fullName})`);
      }
      seenSrNos.add(p.srNo);

      return {
        id: p.id || `cust-${p.srNo}-${nanoid(4)}`,
        srNo: p.srNo,
        setNo: p.setNo,
        setCode: p.setCode,
        firstName: p.firstName,
        surname: p.surname ?? '',
        fullName,
        country: p.country,
        isOverseas: p.isOverseas ?? p.country.toLowerCase() !== 'india',
        stateAssociation: p.stateAssociation ?? null,
        dob: p.dob ?? null,
        age: p.age ?? null,
        specialism: p.specialism,
        battingStyle: p.battingStyle ?? null,
        bowlingStyle: p.bowlingStyle ?? null,
        testCaps: p.testCaps ?? null,
        odiCaps: p.odiCaps ?? null,
        t20Caps: p.t20Caps ?? null,
        iplCaps: p.iplCaps ?? null,
        ipl2026Team: p.ipl2026Team ?? null,
        ipl2026Matches: p.ipl2026Matches ?? null,
        cuaStatus: p.cuaStatus,
        basePriceLakhs: p.basePriceLakhs,
        imageUrl: p.imageUrl ?? null,
      };
    });

    if (duplicateNames.length > 0) {
      res.status(400).json({
        error: `Duplicate player entries detected: ${duplicateNames.slice(0, 5).join(', ')}`,
      });
      return;
    }

    const retNames = new Set<string>();
    const overlap: string[] = [];
    const normalizedRetained: RetainedPlayerRecord[] = parsed.retainedPlayers.map((r, idx) => {
      const lower = r.fullName.toLowerCase();
      if (retNames.has(lower)) {
        warnings.push(`Duplicate retained player: ${r.fullName}`);
      }
      retNames.add(lower);
      if (seenNames.has(lower)) {
        overlap.push(r.fullName);
      }
      return {
        id: r.id || `cust-ret-${idx + 1}`,
        franchiseCode: r.franchiseCode,
        fullName: r.fullName,
        rawName: r.rawName || r.fullName,
        isOverseas: r.isOverseas,
        isTraded: r.isTraded ?? false,
        country: r.country || (r.isOverseas ? 'Overseas' : 'India'),
        role: r.role ?? null,
        salaryLakhs: r.salaryLakhs,
        battingStyle: r.battingStyle ?? null,
        bowlingStyle: r.bowlingStyle ?? null,
        age: r.age ?? null,
        imageUrl: r.imageUrl ?? null,
      };
    });

    if (overlap.length > 0) {
      res.status(400).json({
        error: `Players appear in both Retained and Auction lists: ${overlap.join(', ')}`,
      });
      return;
    }

    const slotNamesMap: Record<number, string> = {};
    if (parsed.slotCategoryNames) {
      for (const [k, v] of Object.entries(parsed.slotCategoryNames)) {
        const num = Number(k);
        if (!Number.isNaN(num)) slotNamesMap[num] = v;
      }
    }

    const slots = buildSlotsFromPlayers(normalizedPlayers, slotNamesMap);
    const key = `custom_${nanoid(8)}`;
    const deductions = Object.fromEntries(FRANCHISE_CODES.map((c) => [c, 0])) as Record<FranchiseCode, number>;

    const bundle: DatasetBundle = {
      key,
      label: parsed.label,
      slots,
      auctionPlayers: normalizedPlayers,
      retainedPlayers: normalizedRetained,
      retentionDeductions: deductions,
      audit: {
        auctionSourceFile: 'Custom Import',
        retainedSourceFile: normalizedRetained.length ? 'Custom Retained Import' : 'None',
        auctionPlayerCount: normalizedPlayers.length,
        slotCount: slots.length,
        retainedPlayerCount: normalizedRetained.length,
        impliedRetainedSalaryCapLakhs: 13000,
        duplicateAuctionNames: [],
        duplicateRetainedNames: [],
        crossListOverlap: [],
        notes: warnings,
        teamSummaries: {} as DatasetBundle['audit']['teamSummaries'],
      },
    };

    db.saveDataset(bundle);
    res.json({ ok: true, key, label: bundle.label, warnings, slotsCount: slots.length, playerCount: normalizedPlayers.length });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid dataset payload' });
  }
});

app.get('/api/rooms', (_req, res) => {
  res.json({ rooms: roomManager.listPublicRooms() });
});

app.post('/api/rooms', (req, res) => {
  try {
    const bodySchema = z.object({
      hostName: z.string().trim().min(2).max(30),
      settings: auctionSettingsSchema,
      datasetKey: z.string().optional(),
    });
    const parsed = bodySchema.parse(req.body);
    const created = roomManager.createRoom(parsed);
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create room' });
  }
});

app.get('/api/rooms/:code', (req, res) => {
  const snapshot = roomManager.getRoomSnapshot(req.params.code);
  if (!snapshot) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  res.json({ snapshot });
});

app.post('/api/rooms/:code/join', (req, res) => {
  try {
    const bodySchema = z.object({
      displayName: z.string().trim().min(2).max(30),
      asSpectator: z.boolean().optional(),
      existingToken: z.string().optional(),
    });
    const parsed = bodySchema.parse(req.body);
    const joined = roomManager.joinRoom({
      roomCode: req.params.code,
      displayName: parsed.displayName,
      asSpectator: parsed.asSpectator,
      existingToken: parsed.existingToken,
    });
    res.json(joined);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to join room' });
  }
});

app.get('/api/rooms/:code/export.csv', (req, res) => {
  const snapshot = roomManager.getRoomSnapshot(req.params.code);
  if (!snapshot) {
    res.status(404).send('Room not found');
    return;
  }
  const rows: string[] = [
    'Franchise,Owner,Player Name,Country,Overseas,Role,Acquisition Type,Price (Lakhs),Price (Crores)',
  ];
  for (const code of FRANCHISE_CODES) {
    const ledger = snapshot.ledgers[code];
    for (const p of ledger.squad) {
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      rows.push(
        [
          code,
          esc(ledger.ownerName || 'CPU / Unclaimed'),
          esc(p.fullName),
          esc(p.country),
          p.isOverseas ? 'Yes' : 'No',
          esc(p.role || 'Unspecified'),
          p.acquisitionType,
          String(p.priceLakhs),
          esc(formatCrores(p.priceLakhs)),
        ].join(',')
      );
    }
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ipl-auction-${snapshot.code}.csv"`);
  res.send(rows.join('\n'));
});

// Serve production Vite build if present
const distDir = path.join(PROJECT_ROOT, 'dist');
app.use(express.static(distDir));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
    next();
    return;
  }
  const indexHtml = path.join(distDir, 'index.html');
  res.sendFile(indexHtml, (err) => {
    if (err) {
      res.status(404).send('Frontend build not found yet. Run npm run dev or npm run build.');
    }
  });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  let boundRoomCode: string | null = null;
  let boundParticipantId: string | null = null;

  const sendError = (code: string, message: string) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ERROR', code, message } satisfies ServerWsMessage));
    }
  };

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as ClientWsMessage;
      if (msg.type === 'PING') {
        ws.send(JSON.stringify({ type: 'PONG', clientTime: msg.clientTime, serverTime: Date.now() } satisfies ServerWsMessage));
        return;
      }

      if (msg.type === 'JOIN_WS') {
        const auth = roomManager.authenticateWs(msg.roomCode, msg.participantToken);
        if (!auth) {
          sendError('AUTH_FAILED', 'Invalid room code or session token');
          return;
        }
        boundRoomCode = auth.room.snapshot.code;
        boundParticipantId = auth.participant.id;
        if (!roomSockets.has(boundRoomCode)) {
          roomSockets.set(boundRoomCode, new Set());
        }
        roomSockets.get(boundRoomCode)!.add({ ws, participantId: boundParticipantId });
        ws.send(
          JSON.stringify({
            type: 'STATE_SYNC',
            snapshot: { ...auth.room.snapshot, serverTime: Date.now() },
          } satisfies ServerWsMessage)
        );
        return;
      }

      if (!boundRoomCode || !boundParticipantId) {
        sendError('NOT_JOINED', 'WebSocket is not authenticated to a room');
        return;
      }

      switch (msg.type) {
        case 'SELECT_FRANCHISE':
          roomManager.selectFranchise(boundRoomCode, boundParticipantId, msg.franchiseCode);
          break;
        case 'ASSIGN_RANDOM_TEAMS':
          roomManager.assignRandomTeams(boundRoomCode, boundParticipantId);
          break;
        case 'KICK_PARTICIPANT':
          roomManager.kickParticipant(boundRoomCode, boundParticipantId, msg.targetParticipantId);
          break;
        case 'UPDATE_SETTINGS':
          roomManager.updateSettings(boundRoomCode, boundParticipantId, auctionSettingsSchema.parse(msg.settings));
          break;
        case 'START_AUCTION':
          roomManager.startAuction(boundRoomCode, boundParticipantId);
          break;
        case 'ENTER_SLOT_NOW':
          roomManager.enterSlotNow(boundRoomCode, boundParticipantId);
          break;
        case 'PLACE_BID':
          roomManager.placeBid(boundRoomCode, boundParticipantId, msg.amountLakhs);
          break;
        case 'PASS_PLAYER':
          roomManager.passPlayer(boundRoomCode, boundParticipantId);
          break;
        case 'SET_AUTO_BID':
          roomManager.setAutoBidLimit(boundRoomCode, boundParticipantId, msg.maxLakhs);
          break;
        case 'PAUSE_AUCTION':
          roomManager.pauseAuction(boundRoomCode, boundParticipantId);
          break;
        case 'RESUME_AUCTION':
          roomManager.resumeAuction(boundRoomCode, boundParticipantId);
          break;
        case 'SKIP_SLOT':
          roomManager.skipSlot(boundRoomCode, boundParticipantId);
          break;
        case 'REOPEN_PLAYERS':
          roomManager.reopenPlayers(boundRoomCode, boundParticipantId, msg.playerIds);
          break;
        case 'END_AUCTION':
          roomManager.endAuction(boundRoomCode, boundParticipantId);
          break;
        case 'SEND_CHAT':
          roomManager.sendChat(boundRoomCode, boundParticipantId, msg.kind, msg.content);
          break;
      }
    } catch (err) {
      sendError('ACTION_FAILED', err instanceof Error ? err.message : 'Action failed');
    }
  });

  ws.on('close', () => {
    if (boundRoomCode && boundParticipantId) {
      const set = roomSockets.get(boundRoomCode);
      if (set) {
        for (const item of set) {
          if (item.ws === ws) set.delete(item);
        }
      }
      roomManager.markDisconnected(boundRoomCode, boundParticipantId);
    }
  });
});

server.listen(PORT, () => {
  console.log(`[IPL AUCTION ARENA] Server running at http://localhost:${PORT} (WS at /ws)`);
});
