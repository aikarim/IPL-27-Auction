import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Eye,
  Play,
  Settings2,
  Shuffle,
  UserMinus,
  Users,
} from 'lucide-react';
import { IPL_FRANCHISES } from '@shared/franchises';
import { croresToLakhs, formatCrores, lakhsToCrores } from '@shared/money';
import type { AuctionSettings, FranchiseCode, RoomParticipant, RoomStateSnapshot } from '@shared/types';
import { ConfirmModal } from '@/components/ConfirmModal';
import { FranchiseBadge } from '@/components/FranchiseBadge';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { useArenaStore } from '@/store/useArenaStore';

interface WaitingLobbyProps {
  snapshot: RoomStateSnapshot;
  me: RoomParticipant;
}

export const WaitingLobby: React.FC<WaitingLobbyProps> = ({ snapshot, me }) => {
  const sendWs = useArenaStore((s) => s.sendWs);
  const pushToast = useArenaStore((s) => s.pushToast);

  const [copiedLink, setCopiedLink] = useState(false);
  const [selectedRetainedTab, setSelectedRetainedTab] = useState<FranchiseCode>(
    me.franchiseCode ?? 'CSK'
  );
  const [retainedRoleFilter, setRetainedRoleFilter] = useState<
    'ALL' | 'BATTER' | 'WICKETKEEPER' | 'ALL-ROUNDER' | 'BOWLER'
  >('ALL');
  const [kickTarget, setKickTarget] = useState<RoomParticipant | null>(null);
  const [editingSettings, setEditingSettings] = useState(false);
  const [draftSettings, setDraftSettings] = useState<AuctionSettings>(snapshot.settings);
  const [draftPurseCr, setDraftPurseCr] = useState(
    String(lakhsToCrores(snapshot.settings.startingPurseLakhs))
  );

  const activePlayers = snapshot.participants.filter((p) => !p.isSpectator);
  const spectators = snapshot.participants.filter((p) => p.isSpectator);
  const everyonePicked = activePlayers.every((p) => p.franchiseCode !== null);
  const enoughPlayers = activePlayers.length >= snapshot.settings.minParticipants;
  const canStart = me.isHost && enoughPlayers && everyonePicked;

  const inviteUrl = `${window.location.origin}/rooms?code=${snapshot.code}`;

  const ownerByFranchise = useMemo(() => {
    const map = new Map<FranchiseCode, RoomParticipant>();
    for (const p of activePlayers) {
      if (p.franchiseCode) map.set(p.franchiseCode, p);
    }
    return map;
  }, [activePlayers]);

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      pushToast('success', 'Invitation link copied to clipboard!');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      pushToast('info', `Room Code: ${snapshot.code}`);
    }
  };

  const selectedLedger = snapshot.ledgers[selectedRetainedTab];

  return (
    <div className="space-y-6">
      {/* LOBBY HEADER & INVITE BAR */}
      <div className="neo-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="neo-badge bg-[#FFE600] px-2.5 py-1 text-xs text-black">
                WAITING LOBBY
              </span>
              <span className="neo-badge bg-[var(--bg-elevated)] px-2.5 py-1 font-mono-num text-xs">
                CODE: {snapshot.code}
              </span>
              <span className="neo-badge bg-[var(--bg-elevated)] px-2.5 py-1 text-xs">
                {snapshot.settings.isPublic ? 'PUBLIC' : 'PRIVATE'}
              </span>
            </div>
            <h1 className="mt-2 font-poster text-3xl uppercase sm:text-4xl">
              {snapshot.settings.roomName}
            </h1>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Dataset: {snapshot.datasetLabel} • Purse:{' '}
              <strong className="font-mono-num">{formatCrores(snapshot.settings.startingPurseLakhs)}</strong>{' '}
              • Timer: <strong className="font-mono-num">{snapshot.settings.timerDurationSec}s</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={copyInvite}
              className="neo-btn inline-flex items-center gap-2 bg-[var(--bg-elevated)] px-4 py-2.5 text-xs text-[var(--text-primary)]"
            >
              {copiedLink ? <Check className="h-4 w-4 text-[#00F5A0]" /> : <Copy className="h-4 w-4" />}
              {copiedLink ? 'COPIED INVITE' : 'COPY INVITE LINK'}
            </button>

            {me.isHost && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setDraftSettings(snapshot.settings);
                    setDraftPurseCr(String(lakhsToCrores(snapshot.settings.startingPurseLakhs)));
                    setEditingSettings((v) => !v);
                  }}
                  className="neo-btn inline-flex items-center gap-2 bg-[var(--bg-elevated)] px-4 py-2.5 text-xs text-[var(--text-primary)]"
                >
                  <Settings2 className="h-4 w-4 text-[#FFE600]" />
                  SETTINGS
                </button>
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'ASSIGN_RANDOM_TEAMS' })}
                  className="neo-btn inline-flex items-center gap-2 bg-[#FF6B00] px-4 py-2.5 text-xs text-black"
                >
                  <Shuffle className="h-4 w-4" />
                  RANDOM TEAMS
                </button>
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => sendWs({ type: 'START_AUCTION' })}
                  className="neo-btn inline-flex items-center gap-2 bg-[#00F5A0] px-5 py-2.5 text-xs text-black"
                >
                  <Play className="h-4 w-4" />
                  START AUCTION
                </button>
              </>
            )}
          </div>
        </div>

        {me.isHost && editingSettings && (
          <div className="mt-4 border-t-[3px] border-black pt-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="block text-xs font-bold">
                <span className="mb-1 block uppercase">Timer (sec)</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={draftSettings.timerDurationSec}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, timerDurationSec: Number(e.target.value) || 20 })
                  }
                  className="neo-input w-full py-1.5 font-mono-num text-xs"
                />
              </label>
              <label className="block text-xs font-bold">
                <span className="mb-1 block uppercase">Purse (₹ Cr)</span>
                <input
                  type="number"
                  min={10}
                  max={500}
                  step="0.5"
                  value={draftPurseCr}
                  onChange={(e) => setDraftPurseCr(e.target.value)}
                  className="neo-input w-full py-1.5 font-mono-num text-xs"
                />
              </label>
              <label className="block text-xs font-bold">
                <span className="mb-1 block uppercase">Max Players</span>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={draftSettings.maxParticipants}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, maxParticipants: Number(e.target.value) || 10 })
                  }
                  className="neo-input w-full py-1.5 font-mono-num text-xs"
                />
              </label>
              <label className="block text-xs font-bold">
                <span className="mb-1 block uppercase">Max Squad</span>
                <input
                  type="number"
                  min={15}
                  max={30}
                  value={draftSettings.maxSquadSize}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, maxSquadSize: Number(e.target.value) || 25 })
                  }
                  className="neo-input w-full py-1.5 font-mono-num text-xs"
                />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-bold">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftSettings.includeRetainedPlayers}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, includeRetainedPlayers: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#FFE600]"
                />
                Include Retained Players
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftSettings.applyRetentionDeductions}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, applyRetentionDeductions: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#FFE600]"
                />
                Apply Retention Deductions
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftSettings.autoBidEnabled}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, autoBidEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#FFE600]"
                />
                Auto-Bidding Allowed
              </label>
              <button
                type="button"
                onClick={() => {
                  sendWs({
                    type: 'UPDATE_SETTINGS',
                    settings: {
                      ...draftSettings,
                      startingPurseLakhs: Math.max(500, croresToLakhs(Number(draftPurseCr) || 130)),
                    },
                  });
                  setEditingSettings(false);
                }}
                className="neo-btn ml-auto bg-[#FFE600] px-4 py-1.5 text-xs text-black"
              >
                APPLY SETTINGS
              </button>
            </div>
          </div>
        )}

        {me.isHost && !canStart && (
          <div className="mt-4 border-2 border-black bg-[#FFE600] px-3.5 py-2 text-xs font-bold text-black">
            {!enoughPlayers
              ? `Waiting for at least ${snapshot.settings.minParticipants} players to join (${activePlayers.length}/${snapshot.settings.minParticipants}). Share code ${snapshot.code} or open another tab to test multiplayer.`
              : 'All joined players must select an IPL franchise (or click RANDOM TEAMS) before starting.'}
          </div>
        )}
      </div>

      {/* PARTICIPANTS + FRANCHISE SELECTION GRID */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Participants List */}
        <div className="neo-card p-5 lg:col-span-4">
          <div className="mb-4 flex items-center justify-between border-b-2 border-black pb-2.5">
            <span className="flex items-center gap-2 font-display text-base font-bold">
              <Users className="h-4 w-4 text-[#FFE600]" />
              MANAGERS ({activePlayers.length}/{snapshot.settings.maxParticipants})
            </span>
          </div>

          <div className="space-y-2.5">
            {activePlayers.map((p) => (
              <div
                key={p.id}
                className="neo-card-sm flex items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full border border-black ${
                        p.connected ? 'bg-[#00F5A0]' : 'bg-[#FF2E4C]'
                      }`}
                      title={p.connected ? 'Connected' : 'Reconnecting'}
                    />
                    <span className="truncate">{p.displayName}</span>
                    {p.isHost && <Crown className="h-3.5 w-3.5 shrink-0 text-[#FFE600]" />}
                    {p.id === me.id && (
                      <span className="border border-black bg-[#FFE600] px-1 text-[9px] text-black">
                        YOU
                      </span>
                    )}
                  </div>
                  <div className="mt-1">
                    {p.franchiseCode ? (
                      <FranchiseBadge code={p.franchiseCode} size="xs" showName />
                    ) : (
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Picking a franchise...
                      </span>
                    )}
                  </div>
                </div>
                {me.isHost && !p.isHost && (
                  <button
                    type="button"
                    onClick={() => setKickTarget(p)}
                    className="neo-btn bg-[#FF2E4C] p-1.5 text-white"
                    title={`Remove ${p.displayName}`}
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {spectators.length > 0 && (
            <div className="mt-5 border-t-2 border-black pt-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase text-[var(--text-muted)]">
                <Eye className="h-3.5 w-3.5" /> Spectators ({spectators.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {spectators.map((sp) => (
                  <span key={sp.id} className="neo-badge bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px]">
                    {sp.displayName}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 10 Franchise Selection Grid */}
        <div className="neo-card p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b-2 border-black pb-2.5">
            <span className="font-display text-base font-bold">
              SELECT YOUR IPL FRANCHISE (1 TEAM PER PLAYER)
            </span>
            {me.franchiseCode && !me.isSpectator && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'SELECT_FRANCHISE', franchiseCode: null })}
                className="neo-badge bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] cursor-pointer"
              >
                Release {me.franchiseCode}
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {IPL_FRANCHISES.map((team) => {
              const owner = ownerByFranchise.get(team.code);
              const isMine = owner?.id === me.id;
              const isLockedByOther = Boolean(owner && !isMine);
              const ledger = snapshot.ledgers[team.code];

              return (
                <button
                  key={team.code}
                  type="button"
                  disabled={me.isSpectator || isLockedByOther}
                  onClick={() => {
                    setSelectedRetainedTab(team.code);
                    if (!me.isSpectator && !isLockedByOther) {
                      sendWs({
                        type: 'SELECT_FRANCHISE',
                        franchiseCode: isMine ? null : team.code,
                      });
                    }
                  }}
                  className={`neo-card-sm relative flex flex-col justify-between p-3.5 text-left transition ${
                    isMine
                      ? 'ring-4 ring-[#FFE600]'
                      : isLockedByOther
                        ? 'opacity-65 cursor-not-allowed'
                        : 'hover:-translate-y-0.5 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <FranchiseBadge code={team.code} size="sm" showName />
                    {isMine ? (
                      <span className="neo-badge bg-[#00F5A0] px-2 py-0.5 text-[10px] text-black">
                        YOUR TEAM
                      </span>
                    ) : owner ? (
                      <span className="neo-badge bg-[#FF2E4C] px-2 py-0.5 text-[10px] text-white">
                        {owner.displayName}
                      </span>
                    ) : (
                      <span className="neo-badge bg-[#FFE600] px-2 py-0.5 text-[10px] text-black">
                        OPEN
                      </span>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-black/30 pt-2.5 font-mono-num text-[11px]">
                    <div>
                      <div className="text-[var(--text-muted)]">Purse Left</div>
                      <div className="font-bold text-[#00F5A0]">
                        {formatCrores(ledger.remainingPurseLakhs)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--text-muted)]">Squad</div>
                      <div className="font-bold">
                        {ledger.totalSquadCount}/{snapshot.settings.maxSquadSize}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--text-muted)]">Overseas</div>
                      <div className="font-bold">
                        {ledger.overseasCount}/{snapshot.settings.maxOverseas}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* DEDICATED RETAINED PLAYERS SECTION BEFORE AUCTION */}
      <div className="neo-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-black pb-3">
          <div>
            <span className="neo-badge bg-[#FF6B00] px-2.5 py-1 text-xs text-black">
              PRE-AUCTION ROSTER &amp; SALARY LEDGER
            </span>
            <h2 className="mt-2 font-poster text-2xl uppercase sm:text-3xl">
              RETAINED PLAYERS BY FRANCHISE
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {IPL_FRANCHISES.map((f) => (
              <button
                key={f.code}
                type="button"
                onClick={() => setSelectedRetainedTab(f.code)}
                className={`neo-badge px-2.5 py-1.5 text-xs cursor-pointer ${
                  selectedRetainedTab === f.code
                    ? 'ring-2 ring-white'
                    : 'opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: f.primaryColor, color: f.textOnPrimary }}
              >
                {f.code}
              </button>
            ))}
          </div>
        </div>

        {/* Selected Team Retention Summary */}
        <div className="mb-5 grid gap-3 sm:grid-cols-5">
          {[
            { label: 'Starting Purse', val: formatCrores(selectedLedger.startingPurseLakhs) },
            { label: 'Retained Spend', val: formatCrores(selectedLedger.retainedSpendLakhs) },
            {
              label: 'Retention Deduction',
              val: formatCrores(selectedLedger.retentionDeductionLakhs),
            },
            {
              label: 'Auction Purse Left',
              val: formatCrores(selectedLedger.remainingPurseLakhs),
              highlight: true,
            },
            {
              label: 'Squad / Overseas',
              val: `${selectedLedger.totalSquadCount}/${snapshot.settings.maxSquadSize} (${selectedLedger.overseasCount}/${snapshot.settings.maxOverseas} OS)`,
            },
          ].map((box) => (
            <div key={box.label} className="neo-card-sm p-3">
              <div className="text-[11px] font-bold uppercase text-[var(--text-muted)]">
                {box.label}
              </div>
              <div
                className={`mt-1 font-mono-num text-base font-extrabold ${
                  box.highlight ? 'text-[#00F5A0]' : ''
                }`}
              >
                {box.val}
              </div>
            </div>
          ))}
        </div>

        {!snapshot.settings.includeRetainedPlayers || selectedLedger.squad.length === 0 ? (
          <div className="border-2 border-dashed border-[#4d4d44] bg-[var(--bg-elevated)] p-6 text-center text-sm text-[var(--text-muted)]">
            Retained players are disabled for this Fresh Mega Auction room — all 10 teams enter with
            full {formatCrores(snapshot.settings.startingPurseLakhs)} purse!
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['ALL', 'All Roles'],
                  ['BATTER', 'Batters'],
                  ['WICKETKEEPER', 'Wicketkeepers'],
                  ['ALL-ROUNDER', 'All-rounders'],
                  ['BOWLER', 'Bowlers'],
                ] as const
              ).map(([roleKey, roleLabel]) => {
                const cnt =
                  roleKey === 'ALL'
                    ? selectedLedger.squad.length
                    : selectedLedger.squad.filter((p) => p.role === roleKey).length;
                const active = retainedRoleFilter === roleKey;
                return (
                  <button
                    key={roleKey}
                    type="button"
                    onClick={() => setRetainedRoleFilter(roleKey)}
                    className={`neo-badge px-2.5 py-1 text-[11px] cursor-pointer ${
                      active
                        ? 'bg-[#FFE600] text-black'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    }`}
                  >
                    {roleLabel} ({cnt})
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {selectedLedger.squad
                .filter((p) => retainedRoleFilter === 'ALL' || p.role === retainedRoleFilter)
                .map((player) => (
                  <div
                    key={player.id}
                    className="neo-card-sm flex items-center justify-between gap-3 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <PlayerAvatar
                        fullName={player.fullName}
                        country={player.country}
                        isOverseas={player.isOverseas}
                        role={player.role}
                        teamHint={player.franchiseCode}
                        imageUrl={player.imageUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-bold">
                          {player.fullName}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                          <span
                            className={`border border-black px-1 py-0.5 ${
                              player.isOverseas
                                ? 'bg-[#FF6B00] text-black'
                                : 'bg-[#0057E2] text-white'
                            }`}
                          >
                            {player.isOverseas ? 'OVERSEAS' : 'INDIA'}
                          </span>
                          {player.acquisitionType === 'traded' && (
                            <span className="border border-black bg-[#FFE600] px-1 py-0.5 text-black">
                              TRADED
                            </span>
                          )}
                          <span className="border border-black bg-[var(--bg-secondary)] px-1 py-0.5 text-[var(--text-primary)]">
                            {player.role ?? 'Role unspecified'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 font-mono-num text-sm font-extrabold text-[#FFE600]">
                      {formatCrores(player.priceLakhs)}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(kickTarget)}
        title="Remove Participant"
        description={`Are you sure you want to remove ${kickTarget?.displayName ?? ''} from the room? Their selected franchise will be freed.`}
        confirmLabel="Remove Player"
        tone="danger"
        onConfirm={() => {
          if (kickTarget) {
            sendWs({ type: 'KICK_PARTICIPANT', targetParticipantId: kickTarget.id });
          }
          setKickTarget(null);
        }}
        onCancel={() => setKickTarget(null)}
      />
    </div>
  );
};
