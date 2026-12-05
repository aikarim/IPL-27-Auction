import React, { useMemo, useState } from 'react';
import { IPL_FRANCHISES, FRANCHISE_MAP } from '@shared/franchises';
import { formatCrores } from '@shared/money';
import type { FranchiseCode, RoomParticipant, RoomStateSnapshot, SquadPlayerEntry } from '@shared/types';
import { FranchiseBadge } from '@/components/FranchiseBadge';
import { PlayerAvatar } from '@/components/PlayerAvatar';

interface TeamDashboardProps {
  snapshot: RoomStateSnapshot;
  me: RoomParticipant;
}

const ROLE_GROUPS: Array<{ key: string; label: string }> = [
  { key: 'BATTER', label: 'Batters' },
  { key: 'WICKETKEEPER', label: 'Wicketkeepers' },
  { key: 'ALL-ROUNDER', label: 'All-rounders' },
  { key: 'BOWLER', label: 'Bowlers' },
  { key: 'UNSPECIFIED', label: 'Other / Unspecified' },
];

export const TeamDashboard: React.FC<TeamDashboardProps> = ({ snapshot, me }) => {
  const [selectedTeam, setSelectedTeam] = useState<FranchiseCode>(
    me.franchiseCode ?? 'CSK'
  );

  const ledger = snapshot.ledgers[selectedTeam];
  const teamInfo = FRANCHISE_MAP[selectedTeam];
  const squadPct = Math.min(100, (ledger.totalSquadCount / snapshot.settings.maxSquadSize) * 100);
  const overseasPct = Math.min(100, (ledger.overseasCount / snapshot.settings.maxOverseas) * 100);

  const groupedSquad = useMemo(() => {
    const map: Record<string, SquadPlayerEntry[]> = {
      BATTER: [],
      WICKETKEEPER: [],
      'ALL-ROUNDER': [],
      BOWLER: [],
      UNSPECIFIED: [],
    };
    for (const p of ledger.squad) {
      if (p.role && map[p.role]) {
        map[p.role].push(p);
      } else {
        map.UNSPECIFIED.push(p);
      }
    }
    return map;
  }, [ledger.squad]);

  return (
    <div className="space-y-6">
      {/* Franchise Selector */}
      <div className="neo-card p-4">
        <div className="mb-3 text-xs font-bold uppercase text-[var(--text-muted)]">
          SELECT FRANCHISE TO INSPECT
        </div>
        <div className="flex flex-wrap gap-2">
          {IPL_FRANCHISES.map((f) => {
            const l = snapshot.ledgers[f.code];
            const active = selectedTeam === f.code;
            return (
              <button
                key={f.code}
                type="button"
                onClick={() => setSelectedTeam(f.code)}
                className={`neo-btn flex items-center gap-2 px-3 py-2 text-xs ${
                  active ? 'ring-4 ring-[#FFE600]' : 'opacity-85 hover:opacity-100'
                }`}
                style={{ backgroundColor: f.primaryColor, color: f.textOnPrimary }}
              >
                <span>{f.code}</span>
                <span className="border border-black bg-black/75 px-1.5 py-0.5 font-mono-num text-[10px] text-[#FFE600]">
                  {l.totalSquadCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Team Overview Header */}
      <div className="neo-card overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-4 border-b-[3px] border-black p-5"
          style={{ backgroundColor: teamInfo.primaryColor, color: teamInfo.textOnPrimary }}
        >
          <div className="flex items-center gap-3">
            <FranchiseBadge code={selectedTeam} size="lg" />
            <div>
              <h2 className="font-poster text-3xl uppercase leading-none">{teamInfo.name}</h2>
              <div className="mt-1 text-xs font-bold uppercase opacity-90">
                Owner: {ledger.ownerName ?? 'Unclaimed'} • {teamInfo.city}
              </div>
            </div>
          </div>
          <div className="border-[3px] border-black bg-black px-4 py-2 text-right text-white shadow-[3px_3px_0px_#000]">
            <div className="text-[10px] font-bold uppercase text-[#FFE600]">REMAINING PURSE</div>
            <div className="font-mono-num text-2xl font-extrabold text-[#00F5A0]">
              {formatCrores(ledger.remainingPurseLakhs)}
            </div>
          </div>
        </div>

        <div className="p-5">
          {/* Metrics Grid */}
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Starting Purse', val: formatCrores(ledger.startingPurseLakhs) },
              {
                label: 'Retention Spend',
                val: formatCrores(ledger.retainedSpendLakhs + ledger.retentionDeductionLakhs),
              },
              { label: 'Auction Spend', val: formatCrores(ledger.auctionSpendLakhs) },
              {
                label: 'Total Players',
                val: `${ledger.totalSquadCount} / ${snapshot.settings.maxSquadSize}`,
              },
              { label: 'Indian Players', val: String(ledger.indianCount) },
              {
                label: 'Overseas Players',
                val: `${ledger.overseasCount} / ${snapshot.settings.maxOverseas}`,
              },
            ].map((m) => (
              <div key={m.label} className="neo-card-sm p-3">
                <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  {m.label}
                </div>
                <div className="mt-1 font-mono-num text-base font-extrabold">{m.val}</div>
              </div>
            ))}
          </div>

          {/* Progress Bars */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex justify-between text-xs font-bold">
                <span>
                  Squad Slots ({ledger.totalSquadCount}/{snapshot.settings.maxSquadSize})
                </span>
                <span className="font-mono-num text-[#00F5A0]">
                  {ledger.squadSlotsRemaining} remaining
                </span>
              </div>
              <div className="h-3.5 w-full border-2 border-black bg-[var(--bg-elevated)]">
                <div className="h-full bg-[#00F5A0]" style={{ width: `${squadPct}%` }} />
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-bold">
                <span>
                  Overseas Slots ({ledger.overseasCount}/{snapshot.settings.maxOverseas})
                </span>
                <span className="font-mono-num text-[#FF6B00]">
                  {ledger.overseasSlotsRemaining} remaining
                </span>
              </div>
              <div className="h-3.5 w-full border-2 border-black bg-[var(--bg-elevated)]">
                <div className="h-full bg-[#FF6B00]" style={{ width: `${overseasPct}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Role-Organised Squad Composition */}
      {ledger.squad.length === 0 ? (
        <div className="neo-card p-10 text-center text-sm text-[var(--text-muted)]">
          No players acquired yet by {teamInfo.name}.
        </div>
      ) : (
        <div className="space-y-5">
          {ROLE_GROUPS.map((grp) => {
            const list = groupedSquad[grp.key];
            if (!list || list.length === 0) return null;
            return (
              <div key={grp.key} className="neo-card p-5">
                <div className="mb-3 flex items-center justify-between border-b-2 border-black pb-2">
                  <h3 className="font-display text-lg font-bold uppercase">
                    {grp.label} ({list.length})
                  </h3>
                  <span className="font-mono-num text-xs font-bold text-[#FFE600]">
                    Total: {formatCrores(list.reduce((s, p) => s + p.priceLakhs, 0))}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {list.map((player) => (
                    <div
                      key={player.id}
                      className="neo-card-sm flex items-center justify-between gap-2.5 p-3"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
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
                              className={`border border-black px-1 ${
                                player.isOverseas
                                  ? 'bg-[#FF6B00] text-black'
                                  : 'bg-[#0057E2] text-white'
                              }`}
                            >
                              {player.country}
                            </span>
                            <span className="border border-black bg-[#FFE600] px-1 text-black">
                              {player.acquisitionType.toUpperCase()}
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
            );
          })}
        </div>
      )}
    </div>
  );
};
