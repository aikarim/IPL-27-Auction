import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Eye,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Settings2,
  Unlock,
  Users,
} from 'lucide-react';
import { croresToLakhs, formatCrores, lakhsToCrores } from '@shared/money';
import { DEFAULT_MEGA_FRESH_SETTINGS, DEFAULT_RETAINED_SETTINGS } from '@shared/schemas';
import type { AuctionSettings, BidIncrementSlab, RoomSummary } from '@shared/types';
import {
  createRoomApi,
  fetchOfficialDataset,
  joinRoomApi,
  listPublicRooms,
  type OfficialDatasetResponse,
} from '@/lib/api';
import { useArenaStore } from '@/store/useArenaStore';

export const RoomsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setSessionCredentials = useArenaStore((s) => s.setSessionCredentials);
  const setSnapshot = useArenaStore((s) => s.setSnapshot);
  const pushToast = useArenaStore((s) => s.pushToast);

  const initialMode = searchParams.get('mode') === 'join' ? 'join' : 'create';
  const initialCode = searchParams.get('code')?.toUpperCase() || '';

  const [activeTab, setActiveTab] = useState<'create' | 'join'>(
    initialCode ? 'join' : initialMode
  );
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [datasetsInfo, setDatasetsInfo] = useState<OfficialDatasetResponse | null>(null);

  // Create form state
  const [hostName, setHostName] = useState('');
  const [datasetKey, setDatasetKey] = useState('ipl_2027_official');
  const [settings, setSettings] = useState<AuctionSettings>(DEFAULT_RETAINED_SETTINGS);
  const [customTimer, setCustomTimer] = useState('20');
  const [purseCrores, setPurseCrores] = useState('130');
  const [creating, setCreating] = useState(false);

  // Join form state
  const [joinCode, setJoinCode] = useState(initialCode);
  const [joinName, setJoinName] = useState('');
  const [asSpectator, setAsSpectator] = useState(false);
  const [joining, setJoining] = useState(false);

  const refreshRooms = async () => {
    setLoadingRooms(true);
    try {
      const list = await listPublicRooms();
      setPublicRooms(list);
    } catch {
      // ignore transient errors
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    refreshRooms();
    fetchOfficialDataset()
      .then(setDatasetsInfo)
      .catch(() => {});
    const iv = setInterval(refreshRooms, 6000);
    return () => clearInterval(iv);
  }, []);

  const applyPreset = (preset: 'retained_2027' | 'mega_fresh') => {
    if (preset === 'retained_2027') {
      setSettings((prev) => ({
        ...DEFAULT_RETAINED_SETTINGS,
        roomName: prev.roomName === DEFAULT_MEGA_FRESH_SETTINGS.roomName ? DEFAULT_RETAINED_SETTINGS.roomName : prev.roomName,
      }));
      setPurseCrores('130');
      setCustomTimer('20');
    } else {
      setSettings((prev) => ({
        ...DEFAULT_MEGA_FRESH_SETTINGS,
        roomName: prev.roomName === DEFAULT_RETAINED_SETTINGS.roomName ? DEFAULT_MEGA_FRESH_SETTINGS.roomName : prev.roomName,
      }));
      setPurseCrores('120');
      setCustomTimer('20');
    }
  };

  const updateSlab = (idx: number, incCrores: string) => {
    const val = Math.max(1, croresToLakhs(Number(incCrores) || 0.05));
    setSettings((prev) => {
      const nextSlabs: BidIncrementSlab[] = prev.incrementSlabs.map((s, i) =>
        i === idx ? { ...s, incrementLakhs: val } : s
      );
      return { ...prev, incrementSlabs: nextSlabs };
    });
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hostName.trim().length < 2) {
      pushToast('error', 'Enter your host name (at least 2 characters)');
      return;
    }

    const finalSettings: AuctionSettings = {
      ...settings,
      timerDurationSec: Math.max(5, Math.min(120, Number(customTimer) || 20)),
      startingPurseLakhs: Math.max(500, croresToLakhs(Number(purseCrores) || 130)),
    };

    setCreating(true);
    try {
      const res = await createRoomApi({
        hostName: hostName.trim(),
        settings: finalSettings,
        datasetKey,
      });
      setSessionCredentials(res.snapshot.code, {
        participantId: res.participantId,
        participantToken: res.participantToken,
        displayName: hostName.trim(),
      });
      setSnapshot(res.snapshot);
      navigate(`/room/${res.snapshot.code}`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent, targetCode?: string, spectateOverride?: boolean) => {
    e.preventDefault();
    const code = (targetCode ?? joinCode).trim().toUpperCase();
    if (!code) {
      pushToast('error', 'Enter a room invitation code');
      return;
    }
    const name = joinName.trim();
    if (name.length < 2) {
      pushToast('error', 'Enter your display name (at least 2 characters)');
      return;
    }

    setJoining(true);
    try {
      const res = await joinRoomApi(code, {
        displayName: name,
        asSpectator: spectateOverride ?? asSpectator,
      });
      setSessionCredentials(res.snapshot.code, {
        participantId: res.participantId,
        participantToken: res.participantToken,
        displayName: name,
      });
      setSnapshot(res.snapshot);
      navigate(`/room/${res.snapshot.code}`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to join room');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="bg-arena-grid px-4 py-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="neo-badge bg-[#FFE600] px-2.5 py-1 text-xs text-black">
              MULTIPLAYER HUB
            </span>
            <h1 className="mt-2 font-poster text-4xl uppercase sm:text-5xl">
              AUCTION ROOMS &amp; LOBBIES
            </h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`neo-btn inline-flex items-center gap-2 px-4 py-2.5 text-xs ${
                activeTab === 'create'
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-[var(--bg-secondary)] text-[var(--text-primary)]'
              }`}
            >
              <Plus className="h-4 w-4" />
              CREATE ROOM
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('join')}
              className={`neo-btn inline-flex items-center gap-2 px-4 py-2.5 text-xs ${
                activeTab === 'join'
                  ? 'bg-[#FF2E4C] text-white'
                  : 'bg-[var(--bg-secondary)] text-[var(--text-primary)]'
              }`}
            >
              <KeyRound className="h-4 w-4" />
              JOIN WITH CODE
            </button>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* LEFT: CREATE OR PRIVATE JOIN FORM */}
          <div className="lg:col-span-7">
            {activeTab === 'create' ? (
              <form onSubmit={handleCreateRoom} className="neo-card p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-black pb-4">
                  <div className="flex items-center gap-2 font-display text-xl font-bold">
                    <Settings2 className="h-5 w-5 text-[#FFE600]" />
                    CONFIGURE NEW AUCTION ROOM
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => applyPreset('retained_2027')}
                      className={`neo-badge px-2.5 py-1 text-[11px] cursor-pointer ${
                        settings.auctionFormat === 'retained_2027'
                          ? 'bg-[#FFE600] text-black'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      }`}
                    >
                      IPL 2027 Retained (₹130 Cr)
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('mega_fresh')}
                      className={`neo-badge px-2.5 py-1 text-[11px] cursor-pointer ${
                        settings.auctionFormat === 'mega_fresh'
                          ? 'bg-[#FF6B00] text-black'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      }`}
                    >
                      Fresh Mega (₹120 Cr)
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-bold uppercase">Your Host Name</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={30}
                      placeholder="e.g. Irfan"
                      value={hostName}
                      onChange={(e) => setHostName(e.target.value)}
                      className="neo-input w-full text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-bold uppercase">Room Name</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={48}
                      value={settings.roomName}
                      onChange={(e) => setSettings({ ...settings, roomName: e.target.value })}
                      className="neo-input w-full text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-bold uppercase">Visibility</span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSettings({ ...settings, isPublic: true })}
                        className={`neo-btn flex items-center justify-center gap-1.5 py-2.5 text-xs ${
                          settings.isPublic
                            ? 'bg-[#00F5A0] text-black'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        }`}
                      >
                        <Unlock className="h-3.5 w-3.5" /> Public
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettings({ ...settings, isPublic: false })}
                        className={`neo-btn flex items-center justify-center gap-1.5 py-2.5 text-xs ${
                          !settings.isPublic
                            ? 'bg-[#FF6B00] text-black'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5" /> Private
                      </button>
                    </div>
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-bold uppercase">Player Dataset</span>
                    <select
                      value={datasetKey}
                      onChange={(e) => setDatasetKey(e.target.value)}
                      className="neo-input w-full text-sm"
                    >
                      <option value="ipl_2027_official">
                        TATA IPL 2027 Official (282 Players, 39 Sets)
                      </option>
                      {datasetsInfo?.customDatasets.map((cd) => (
                        <option key={cd.key} value={cd.key}>
                          {cd.label} ({cd.auctionCount} Players)
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-bold uppercase">
                      Starting Purse (₹ Crores)
                    </span>
                    <input
                      type="number"
                      min={10}
                      max={500}
                      step="0.5"
                      value={purseCrores}
                      onChange={(e) => setPurseCrores(e.target.value)}
                      className="neo-input w-full font-mono-num text-sm"
                    />
                    <span className="mt-1 block text-[11px] text-[var(--text-muted)]">
                      {settings.includeRetainedPlayers
                        ? 'IPL 2027 Retained PDF requires ₹130 Cr so GT stays positive (₹8.75 Cr left).'
                        : 'Fresh Mega Auction standard purse: ₹120 Cr.'}
                    </span>
                  </label>

                  <div>
                    <span className="mb-1.5 block text-xs font-bold uppercase">
                      Auction Timer (Seconds)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {['10', '15', '20', '30', '45'].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setCustomTimer(sec)}
                          className={`neo-badge px-2.5 py-1.5 font-mono-num text-xs cursor-pointer ${
                            customTimer === sec
                              ? 'bg-[#FFE600] text-black'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={customTimer}
                        onChange={(e) => setCustomTimer(e.target.value)}
                        aria-label="Custom timer seconds"
                        className="neo-input w-20 py-1 font-mono-num text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-1 block text-xs font-bold uppercase">Min Players</span>
                      <input
                        type="number"
                        min={2}
                        max={10}
                        value={settings.minParticipants}
                        onChange={(e) =>
                          setSettings({ ...settings, minParticipants: Number(e.target.value) })
                        }
                        className="neo-input w-full font-mono-num text-sm"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-bold uppercase">Max Players</span>
                      <input
                        type="number"
                        min={2}
                        max={10}
                        value={settings.maxParticipants}
                        onChange={(e) =>
                          setSettings({ ...settings, maxParticipants: Number(e.target.value) })
                        }
                        className="neo-input w-full font-mono-num text-sm"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-bold uppercase">Max Squad</span>
                      <input
                        type="number"
                        min={15}
                        max={30}
                        value={settings.maxSquadSize}
                        onChange={(e) =>
                          setSettings({ ...settings, maxSquadSize: Number(e.target.value) })
                        }
                        className="neo-input w-full font-mono-num text-sm"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-bold uppercase">Min Squad</span>
                      <input
                        type="number"
                        min={11}
                        max={25}
                        value={settings.minSquadSize}
                        onChange={(e) =>
                          setSettings({ ...settings, minSquadSize: Number(e.target.value) })
                        }
                        className="neo-input w-full font-mono-num text-sm"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-bold uppercase">Max OS</span>
                      <input
                        type="number"
                        min={4}
                        max={12}
                        value={settings.maxOverseas}
                        onChange={(e) =>
                          setSettings({ ...settings, maxOverseas: Number(e.target.value) })
                        }
                        className="neo-input w-full font-mono-num text-sm"
                      />
                    </label>
                  </div>
                </div>

                {/* Bid Increment Ladder Config */}
                <div className="mt-5 border-t-2 border-black pt-4">
                  <span className="mb-2 block text-xs font-bold uppercase">
                    Bid Increment Slabs (₹ Crores)
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {settings.incrementSlabs.map((slab, idx) => {
                      const label =
                        slab.upToLakhs === null
                          ? '₹5.00 Cr+'
                          : idx === 0
                            ? `< ${formatCrores(slab.upToLakhs)}`
                            : `< ${formatCrores(slab.upToLakhs)}`;
                      return (
                        <label key={idx} className="neo-card-sm p-2 text-xs">
                          <span className="block font-bold text-[var(--text-muted)]">{label}</span>
                          <input
                            type="number"
                            step="0.05"
                            min="0.05"
                            max="5"
                            value={lakhsToCrores(slab.incrementLakhs).toFixed(2)}
                            onChange={(e) => updateSlab(idx, e.target.value)}
                            className="mt-1 w-full border border-black bg-[var(--bg-secondary)] px-2 py-1 font-mono-num text-xs font-bold"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Toggles */}
                <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                  {[
                    {
                      key: 'includeRetainedPlayers',
                      label: 'Include IPL 2027 Retained Players',
                    },
                    {
                      key: 'applyRetentionDeductions',
                      label: 'Apply Official Retention Deductions',
                    },
                    {
                      key: 'reserveMinSquadBudget',
                      label: 'Guard Budget for Min Squad Size',
                    },
                    {
                      key: 'autoBidEnabled',
                      label: 'Allow Auto-Bid Proxy Ceilings',
                    },
                    {
                      key: 'soundEnabledByDefault',
                      label: 'Room Sound Effects ON',
                    },
                  ].map((item) => {
                    const k = item.key as keyof AuctionSettings;
                    const checked = Boolean(settings[k]);
                    return (
                      <label
                        key={item.key}
                        className="neo-card-sm flex cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-xs font-bold"
                      >
                        <span>{item.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setSettings({ ...settings, [k]: e.target.checked })}
                          className="h-4 w-4 accent-[#FFE600]"
                        />
                      </label>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="neo-btn mt-6 w-full bg-[#FFE600] py-3.5 text-sm text-black"
                >
                  {creating ? 'CREATING ROOM...' : 'LAUNCH AUCTION ROOM →'}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => handleJoinSubmit(e)} className="neo-card p-6">
                <div className="mb-5 border-b-[3px] border-black pb-4 font-display text-xl font-bold">
                  JOIN BY INVITATION CODE
                </div>
                <div className="space-y-4">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-bold uppercase">
                      6-Character Room Code
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={8}
                      placeholder="e.g. K7M9P2"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      className="neo-input w-full font-mono-num text-xl font-extrabold uppercase tracking-widest"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-bold uppercase">Your Name</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={30}
                      placeholder="Enter your manager name"
                      value={joinName}
                      onChange={(e) => setJoinName(e.target.value)}
                      className="neo-input w-full text-sm"
                    />
                  </label>
                  <label className="neo-card-sm flex cursor-pointer items-center justify-between p-3 text-xs font-bold">
                    <span className="flex items-center gap-2">
                      <Eye className="h-4 w-4 text-[#FFE600]" />
                      Join as Spectator (Watch live without bidding)
                    </span>
                    <input
                      type="checkbox"
                      checked={asSpectator}
                      onChange={(e) => setAsSpectator(e.target.checked)}
                      className="h-4 w-4 accent-[#FFE600]"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={joining}
                  className="neo-btn mt-6 w-full bg-[#FF2E4C] py-3.5 text-sm text-white"
                >
                  {joining ? 'ENTERING ROOM...' : 'ENTER AUCTION ROOM →'}
                </button>
              </form>
            )}
          </div>

          {/* RIGHT: PUBLIC ROOMS DIRECTORY */}
          <div className="lg:col-span-5">
            <div className="neo-card p-6">
              <div className="mb-4 flex items-center justify-between border-b-[3px] border-black pb-3">
                <div className="flex items-center gap-2 font-display text-lg font-bold">
                  <Users className="h-5 w-5 text-[#00F5A0]" />
                  PUBLIC ROOMS ({publicRooms.length})
                </div>
                <button
                  type="button"
                  onClick={refreshRooms}
                  className="neo-btn bg-[var(--bg-elevated)] p-2 text-xs text-[var(--text-primary)]"
                  title="Refresh public rooms"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingRooms ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {activeTab === 'create' && (
                <label className="mb-4 block">
                  <span className="mb-1 block text-[11px] font-bold uppercase text-[var(--text-muted)]">
                    Quick-Join Display Name (for clicking Join below)
                  </span>
                  <input
                    type="text"
                    placeholder="Your display name..."
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    className="neo-input w-full py-2 text-xs"
                  />
                </label>
              )}

              {publicRooms.length === 0 ? (
                <div className="border-[2.5px] border-dashed border-[#4d4d44] bg-[var(--bg-elevated)] p-8 text-center">
                  <div className="font-display text-base font-bold">No Public Rooms Active</div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Create a public room on the left and it will instantly appear here for friends
                    to discover.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {publicRooms.map((room) => {
                    const isWaiting = room.phase === 'waiting';
                    const isFull = room.participantCount >= room.maxParticipants;
                    return (
                      <div key={room.code} className="neo-card-sm p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-base font-bold">{room.name}</div>
                            <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                              Host: <strong>{room.hostName}</strong> • Code:{' '}
                              <span className="font-mono-num font-bold text-[#FFE600]">
                                {room.code}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`neo-badge px-2 py-0.5 text-[10px] ${
                              isWaiting
                                ? 'bg-[#00F5A0] text-black'
                                : room.phase === 'completed'
                                  ? 'bg-[#FFE600] text-black'
                                  : 'bg-[#FF2E4C] text-white'
                            }`}
                          >
                            {room.phase.toUpperCase()}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t-2 border-black pt-3">
                          <div className="flex items-center gap-3 font-mono-num text-xs">
                            <span>
                              Players:{' '}
                              <strong>
                                {room.participantCount}/{room.maxParticipants}
                              </strong>
                            </span>
                            {room.spectatorCount > 0 && (
                              <span className="text-[var(--text-muted)]">
                                👁 {room.spectatorCount}
                              </span>
                            )}
                          </div>
                          <div className="flex gap-2">
                            {isWaiting && !isFull ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  if (joinName.trim().length < 2) {
                                    setActiveTab('join');
                                    setJoinCode(room.code);
                                    setAsSpectator(false);
                                    pushToast('info', 'Enter your display name to join this room');
                                    return;
                                  }
                                  handleJoinSubmit(e, room.code, false);
                                }}
                                className="neo-btn bg-[#FFE600] px-3 py-1.5 text-xs text-black"
                              >
                                JOIN ROOM
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  if (joinName.trim().length < 2) {
                                    setActiveTab('join');
                                    setJoinCode(room.code);
                                    setAsSpectator(true);
                                    pushToast('info', 'Auction already started — enter name to Spectate');
                                    return;
                                  }
                                  handleJoinSubmit(e, room.code, true);
                                }}
                                className="neo-btn bg-[var(--bg-secondary)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                              >
                                SPECTATE
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
