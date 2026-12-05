import React, { useMemo, useState } from 'react';
import { CheckSquare, Flag, Play, RotateCcw, Search, Square } from 'lucide-react';
import { formatCrores } from '@shared/money';
import type { RoomParticipant, RoomStateSnapshot } from '@shared/types';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { useArenaStore } from '@/store/useArenaStore';

interface UnsoldPoolStageProps {
  snapshot: RoomStateSnapshot;
  me: RoomParticipant;
}

export const UnsoldPoolStage: React.FC<UnsoldPoolStageProps> = ({ snapshot, me }) => {
  const sendWs = useArenaStore((s) => s.sendWs);
  const [filterTab, setFilterTab] = useState<'all' | 'unsold' | 'skipped'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const poolCandidates = useMemo(() => {
    return snapshot.pool
      .filter((item) => {
        if (item.status !== 'unsold' && item.status !== 'skipped') return false;
        if (filterTab !== 'all' && item.status !== filterTab) return false;
        const player = snapshot.playersById[item.playerId];
        if (!player) return false;
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          player.fullName.toLowerCase().includes(q) ||
          player.country.toLowerCase().includes(q) ||
          player.specialism.toLowerCase().includes(q) ||
          player.setCode.toLowerCase().includes(q)
        );
      })
      .map((item) => ({ item, player: snapshot.playersById[item.playerId]! }));
  }, [snapshot.pool, snapshot.playersById, filterTab, searchQuery]);

  const unsoldCount = snapshot.pool.filter((p) => p.status === 'unsold').length;
  const skippedCount = snapshot.pool.filter((p) => p.status === 'skipped').length;

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectVisible = () => {
    setSelectedIds(poolCandidates.map((c) => c.player.id));
  };

  return (
    <div className="space-y-5">
      <div className="neo-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="neo-badge bg-[#FF6B00] px-2.5 py-1 text-xs text-black">
              FINAL ACCELERATED POOL
            </span>
            <h2 className="mt-2 font-poster text-3xl uppercase sm:text-4xl">
              UNSOLD &amp; SKIPPED PLAYERS ({unsoldCount + skippedCount})
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Regular sets have concluded. {me.isHost ? 'Select any unsold or skipped players to bring back for an accelerated bidding round, or finish the auction.' : 'Waiting for Host to reopen players or finalize the auction.'}
            </p>
          </div>

          {me.isHost && (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => {
                  sendWs({ type: 'REOPEN_PLAYERS', playerIds: selectedIds });
                  setSelectedIds([]);
                }}
                className="neo-btn inline-flex items-center gap-2 bg-[#00F5A0] px-5 py-2.5 text-xs text-black"
              >
                <Play className="h-4 w-4" />
                REOPEN SELECTED ({selectedIds.length})
              </button>
              <button
                type="button"
                onClick={() => sendWs({ type: 'END_AUCTION' })}
                className="neo-btn inline-flex items-center gap-2 bg-[#FFE600] px-5 py-2.5 text-xs text-black"
              >
                <Flag className="h-4 w-4" />
                FINISH &amp; VIEW RESULTS
              </button>
            </div>
          )}
        </div>

        {/* Filter Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t-2 border-black pt-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: `All (${unsoldCount + skippedCount})` },
              { id: 'unsold', label: `Unsold (${unsoldCount})` },
              { id: 'skipped', label: `Skipped (${skippedCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id as 'all' | 'unsold' | 'skipped')}
                className={`neo-badge px-3 py-1.5 text-xs cursor-pointer ${
                  filterTab === tab.id
                    ? 'bg-[#FFE600] text-black'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}

            {me.isHost && poolCandidates.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={selectVisible}
                  className="neo-badge bg-[#FF6B00] px-3 py-1.5 text-xs text-black cursor-pointer"
                >
                  Select All Visible
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="neo-badge inline-flex items-center gap-1 bg-[var(--bg-elevated)] px-3 py-1.5 text-xs cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" /> Clear
                  </button>
                )}
              </>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Search name, role, country..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="neo-input w-full py-1.5 pl-9 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Candidate Grid */}
      {poolCandidates.length === 0 ? (
        <div className="neo-card p-10 text-center text-sm text-[var(--text-muted)]">
          No unsold or skipped players match your filter.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {poolCandidates.map(({ item, player }) => {
            const checked = selectedIds.includes(player.id);
            return (
              <div
                key={player.id}
                onClick={() => me.isHost && toggleId(player.id)}
                className={`neo-card-sm flex items-center justify-between gap-3 p-3 ${
                  me.isHost ? 'cursor-pointer hover:-translate-y-0.5 transition' : ''
                } ${checked ? 'ring-3 ring-[#00F5A0]' : ''}`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <PlayerAvatar
                    fullName={player.fullName}
                    country={player.country}
                    isOverseas={player.isOverseas}
                    role={player.specialism}
                    teamHint={player.ipl2026Team}
                    imageUrl={player.imageUrl}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-bold">{player.fullName}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                      <span className="border border-black bg-[var(--bg-secondary)] px-1">
                        {player.setCode}
                      </span>
                      <span className="text-[var(--text-muted)]">{player.specialism}</span>
                      <span
                        className={`px-1 border border-black ${
                          item.status === 'unsold'
                            ? 'bg-[#FF2E4C] text-white'
                            : 'bg-[#FFE600] text-black'
                        }`}
                      >
                        {item.status.toUpperCase()}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="font-mono-num text-xs font-extrabold text-[#FFE600]">
                    {formatCrores(player.basePriceLakhs)}
                  </span>
                  {me.isHost &&
                    (checked ? (
                      <CheckSquare className="h-4 w-4 text-[#00F5A0]" />
                    ) : (
                      <Square className="h-4 w-4 text-[var(--text-muted)]" />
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
