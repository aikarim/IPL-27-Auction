import type {
  AuctionPlayerRecord,
  AuctionSettings,
  DatasetAudit,
  FranchiseCode,
  PlayerSlot,
  RetainedPlayerRecord,
  RoomStateSnapshot,
  RoomSummary,
} from '@shared/types';

export interface OfficialDatasetResponse {
  key: string;
  label: string;
  slots: PlayerSlot[];
  auctionPlayers: AuctionPlayerRecord[];
  retainedPlayers: RetainedPlayerRecord[];
  retentionDeductions: Record<FranchiseCode, number>;
  audit: DatasetAudit;
  customDatasets: Array<{
    key: string;
    label: string;
    auctionCount: number;
    retainedCount: number;
    createdAt: number;
  }>;
}

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export function getWsUrl(): string {
  const explicitWs = (import.meta.env.VITE_WS_BASE_URL as string | undefined)?.replace(/\/+$/, '');
  if (explicitWs) return explicitWs.endsWith('/ws') ? explicitWs : `${explicitWs}/ws`;

  if (API_BASE_URL) {
    const wsBase = API_BASE_URL.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
    return `${wsBase}/ws`;
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function getCsvExportUrl(roomCode: string): string {
  return apiUrl(`/api/rooms/${encodeURIComponent(roomCode)}/export.csv`);
}

async function handleJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(
      !res.ok
        ? `API request failed (${res.status}). If hosted statically on Vercel, set VITE_API_BASE_URL to your backend server.`
        : 'Invalid server response'
    );
  }
  if (!res.ok) {
    const errMsg = (data as { error?: string } | null)?.error;
    throw new Error(errMsg || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchOfficialDataset(): Promise<OfficialDatasetResponse> {
  const res = await fetch(apiUrl('/api/datasets/official'));
  return handleJson<OfficialDatasetResponse>(res);
}

export async function importCustomDataset(payload: {
  label: string;
  auctionPlayers: unknown[];
  retainedPlayers: unknown[];
  slotCategoryNames?: Record<string, string>;
}): Promise<{ ok: boolean; key: string; label: string; warnings: string[]; slotsCount: number; playerCount: number }> {
  const res = await fetch(apiUrl('/api/datasets/import'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function listPublicRooms(): Promise<RoomSummary[]> {
  const res = await fetch(apiUrl('/api/rooms'));
  const data = await handleJson<{ rooms: RoomSummary[] }>(res);
  return data.rooms;
}

export async function createRoomApi(payload: {
  hostName: string;
  settings: AuctionSettings;
  datasetKey?: string;
}): Promise<{ snapshot: RoomStateSnapshot; participantId: string; participantToken: string }> {
  const res = await fetch(apiUrl('/api/rooms'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function joinRoomApi(
  roomCode: string,
  payload: { displayName: string; asSpectator?: boolean; existingToken?: string }
): Promise<{ snapshot: RoomStateSnapshot; participantId: string; participantToken: string }> {
  const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(roomCode)}/join`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function fetchRoomSnapshot(roomCode: string): Promise<RoomStateSnapshot> {
  const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(roomCode)}`));
  const data = await handleJson<{ snapshot: RoomStateSnapshot }>(res);
  return data.snapshot;
}
