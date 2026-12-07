import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { FRANCHISE_MAP } from '@shared/franchises';
import { formatCrores } from '@shared/money';
import type {
  FranchiseCode,
  RoomParticipant,
  SquadPlayerEntry,
  TeamLedger,
} from '@shared/types';
import { FranchiseBadge } from '@/components/FranchiseBadge';

interface SquadListProps {
  franchiseCode: FranchiseCode;
  ownerName: string;
  squad: SquadPlayerEntry[];
  maxHeightClass?: string;
}

export const SquadDropdownList: React.FC<SquadListProps> = ({
  franchiseCode,
  ownerName,
  squad,
  maxHeightClass = 'max-h-52',
}) => {
  const sortedSquad = [...squad].sort((a, b) => b.priceLakhs - a.priceLakhs);
  return (
    <div className="border-t-2 border-black bg-[var(--bg-primary)]/60 p-2">
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase text-[var(--text-muted)]">
        <span>
          {franchiseCode} — {ownerName}
        </span>
        <span>{squad.length} Players</span>
      </div>
      {sortedSquad.length === 0 ? (
        <div className="py-2 text-center text-[11px] text-[var(--text-muted)]">
          No players acquired yet.
        </div>
      ) : (
        <div className={`${maxHeightClass} space-y-1 overflow-y-auto pr-1`}>
          {sortedSquad.map((p, idx) => {
            const isRetained =
              p.acquisitionType === 'retained' || p.acquisitionType === 'traded';
            return (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 border-b border-black/25 pb-1 text-[11px]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                      {idx + 1}.
                    </span>
                    <span className="truncate font-bold">{p.fullName}</span>
                    <span
                      className={`shrink-0 border border-black px-1 text-[8px] font-extrabold uppercase ${
                        isRetained
                          ? 'bg-[#FFE600] text-black'
                          : 'bg-[#00F5A0] text-black'
                      }`}
                    >
                      {p.acquisitionType === 'traded'
                        ? 'TRD'
                        : isRetained
                          ? 'RET'
                          : 'AUC'}
                    </span>
                  </div>
                  <div className="pl-4 text-[9px] font-semibold text-[var(--text-muted)]">
                    {p.role ?? 'Role Unspecified'} • {p.isOverseas ? `OS (${p.country})` : 'India'}
                  </div>
                </div>
                <span className="shrink-0 font-mono-num font-extrabold text-[#FFE600]">
                  {formatCrores(p.priceLakhs)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface ParticipantTeamCardProps {
  participant: RoomParticipant;
  isMe: boolean;
  ledger: TeamLedger;
  maxSquadSize: number;
  maxOverseas: number;
  isLeading: boolean;
  hasPassed: boolean;
  canBid: boolean;
  lockReason: string | null;
  expanded: boolean;
  onToggleExpand: () => void;
}

export const ParticipantTeamCard: React.FC<ParticipantTeamCardProps> = ({
  participant,
  isMe,
  ledger,
  maxSquadSize,
  maxOverseas,
  isLeading,
  hasPassed,
  canBid,
  lockReason,
  expanded,
  onToggleExpand,
}) => {
  const code = ledger.franchiseCode;
  const team = FRANCHISE_MAP[code];
  const totalSpentLakhs =
    ledger.retainedSpendLakhs + ledger.retentionDeductionLakhs + ledger.auctionSpendLakhs;

  return (
    <div
      className={`neo-card-sm overflow-hidden transition-colors ${
        isLeading ? 'ring-2 ring-[#00F5A0]' : ''
      }`}
    >
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        className="w-full p-2 text-left transition hover:bg-[var(--bg-secondary)]/60 cursor-pointer"
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <FranchiseBadge code={code} size="xs" />
            <div className="min-w-0">
              <div className="flex items-center gap-1 truncate font-display text-xs font-bold">
                <span>{code}</span>
                <span className="text-[var(--text-muted)]">|</span>
                <span className="truncate">{participant.displayName}</span>
                {isMe && (
                  <span className="border border-black bg-[#FFE600] px-1 text-[8px] font-extrabold text-black">
                    YOU
                  </span>
                )}
              </div>
              <div className="truncate text-[10px] font-medium text-[var(--text-muted)]">
                {team.name}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isLeading ? (
              <span className="border border-black bg-[#00F5A0] px-1.5 py-0.5 font-display text-[9px] font-extrabold text-black">
                LEADING
              </span>
            ) : hasPassed ? (
              <span className="border border-black bg-[#44443d] px-1.5 py-0.5 font-display text-[9px] font-extrabold text-white">
                PASSED
              </span>
            ) : !canBid ? (
              <span
                className="border border-black bg-[#FF2E4C] px-1.5 py-0.5 font-display text-[9px] font-extrabold text-white"
                title={lockReason ?? ''}
              >
                LOCKED
              </span>
            ) : null}
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5 text-[#FFE600]" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            )}
          </div>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-black/25 pt-1 font-mono-num text-[10px]">
          <span>
            <strong>{ledger.totalSquadCount}</strong>/{maxSquadSize} Pl •{' '}
            <strong>{ledger.overseasCount}</strong>/{maxOverseas} OS
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-muted)]">
              Spent: <strong className="text-[var(--text-primary)]">{formatCrores(totalSpentLakhs)}</strong>
            </span>
            <span className="text-[#00F5A0]">
              Left: <strong>{formatCrores(ledger.remainingPurseLakhs)}</strong>
            </span>
          </div>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <SquadDropdownList
              franchiseCode={code}
              ownerName={participant.displayName}
              squad={ledger.squad}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
