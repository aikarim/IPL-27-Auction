import React, { useState } from 'react';
import { History } from 'lucide-react';
import { formatCrores } from '@shared/money';
import type { RoomStateSnapshot } from '@shared/types';
import { FranchiseBadge } from '@/components/FranchiseBadge';

export const AuctionHistoryView: React.FC<{ snapshot: RoomStateSnapshot }> = ({ snapshot }) => {
  const [tab, setTab] = useState<'sales' | 'bids' | 'transactions'>('sales');

  const settledPlayers = snapshot.pool.filter(
    (p) => p.status === 'sold' || p.status === 'unsold' || p.status === 'skipped'
  );

  return (
    <div className="neo-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-black pb-3">
        <div className="flex items-center gap-2 font-display text-lg font-bold uppercase">
          <History className="h-5 w-5 text-[#FFE600]" />
          AUCTION LEDGER &amp; BID HISTORY
        </div>
        <div className="flex gap-2">
          {[
            { id: 'sales', label: `Player Outcomes (${settledPlayers.length})` },
            { id: 'bids', label: `All Bids (${snapshot.allBids.length})` },
            { id: 'transactions', label: `Transactions (${snapshot.transactions.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'sales' | 'bids' | 'transactions')}
              className={`neo-badge px-3 py-1.5 text-xs cursor-pointer ${
                tab === t.id
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'sales' && (
        <div className="max-h-[520px] overflow-y-auto">
          {settledPlayers.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              No players have been auctioned yet.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-black bg-[var(--bg-elevated)] font-display uppercase">
                  <th className="p-2.5">Set</th>
                  <th className="p-2.5">Player</th>
                  <th className="p-2.5">Role</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Team</th>
                  <th className="p-2.5">Final Price</th>
                </tr>
              </thead>
              <tbody>
                {settledPlayers.map((item) => {
                  const p = snapshot.playersById[item.playerId];
                  if (!p) return null;
                  return (
                    <tr key={item.playerId} className="border-b border-black/20">
                      <td className="p-2.5 font-mono-num font-bold">{item.setCode}</td>
                      <td className="p-2.5 font-bold">{p.fullName}</td>
                      <td className="p-2.5 text-[var(--text-muted)]">{p.specialism}</td>
                      <td className="p-2.5">
                        <span
                          className={`neo-badge px-1.5 py-0.5 text-[10px] ${
                            item.status === 'sold'
                              ? 'bg-[#00F5A0] text-black'
                              : item.status === 'unsold'
                                ? 'bg-[#FF2E4C] text-white'
                                : 'bg-[#FFE600] text-black'
                          }`}
                        >
                          {item.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="p-2.5">
                        {item.soldToFranchise ? (
                          <FranchiseBadge code={item.soldToFranchise} size="xs" />
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="p-2.5 font-mono-num font-bold text-[#FFE600]">
                        {item.soldPriceLakhs ? formatCrores(item.soldPriceLakhs) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'bids' && (
        <div className="max-h-[520px] space-y-2 overflow-y-auto">
          {snapshot.allBids.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              No bids placed yet.
            </div>
          ) : (
            snapshot.allBids.map((b) => {
              const p = snapshot.playersById[b.playerId];
              return (
                <div
                  key={b.id}
                  className="neo-card-sm flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <FranchiseBadge code={b.franchiseCode} size="xs" />
                    <span className="font-bold">{b.bidderName}</span>
                    <span className="text-[var(--text-muted)]">bid on</span>
                    <span className="font-bold">{p?.fullName ?? b.playerId}</span>
                  </div>
                  <span className="font-mono-num font-extrabold text-[#FFE600]">
                    {formatCrores(b.amountLakhs)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'transactions' && (
        <div className="max-h-[520px] space-y-2 overflow-y-auto">
          {snapshot.transactions
            .slice()
            .reverse()
            .map((tx) => (
              <div
                key={tx.id}
                className="neo-card-sm flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div>
                  <span className="neo-badge mr-2 bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[10px]">
                    {tx.type.toUpperCase()}
                  </span>
                  <span className="font-medium">{tx.description}</span>
                </div>
                {tx.amountLakhs > 0 && tx.type !== 'slot_skipped' && (
                  <span className="font-mono-num font-bold text-[#FFE600]">
                    {formatCrores(tx.amountLakhs)}
                  </span>
                )}
              </div>
            ))}
        </div>
      )}
    </div>
  );
};
