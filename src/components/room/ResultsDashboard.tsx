import React, { useMemo } from 'react';
import { Download, FileSpreadsheet, Trophy } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { computeAuctionAnalytics } from '@shared/analytics';
import { FRANCHISE_CODES, FRANCHISE_MAP } from '@shared/franchises';
import { formatCrores } from '@shared/money';
import type { RoomStateSnapshot } from '@shared/types';
import { FranchiseBadge } from '@/components/FranchiseBadge';
import { getCsvExportUrl } from '@/lib/api';

export const ResultsDashboard: React.FC<{ snapshot: RoomStateSnapshot }> = ({ snapshot }) => {
  const analytics = useMemo(() => computeAuctionAnalytics(snapshot), [snapshot]);

  const participatingTeams = useMemo(() => {
    const active = FRANCHISE_CODES.filter((c) => snapshot.ledgers[c]?.participantId !== null);
    return active.length > 0 ? active : FRANCHISE_CODES;
  }, [snapshot.ledgers]);

  const exportPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    doc.setFontSize(18);
    doc.text(`IPL AUCTION ARENA - ${snapshot.settings.roomName}`, 40, 44);
    doc.setFontSize(10);
    doc.text(
      `Room Code: ${snapshot.code} | Dataset: ${snapshot.datasetLabel} | Players Sold: ${analytics.totalPlayersSold} | Unsold: ${analytics.totalPlayersUnsold}`,
      40,
      62
    );

    const summaryRows = [
      [
        'Most Expensive (Auction)',
        analytics.mostExpensiveAuctionPlayer
          ? `${analytics.mostExpensiveAuctionPlayer.fullName} (${analytics.mostExpensiveAuctionPlayer.franchiseCode}) - ${formatCrores(analytics.mostExpensiveAuctionPlayer.priceLakhs)}`
          : 'N/A',
      ],
      [
        'Most Expensive (Overseas)',
        analytics.mostExpensiveOverseasPlayer
          ? `${analytics.mostExpensiveOverseasPlayer.fullName} (${analytics.mostExpensiveOverseasPlayer.franchiseCode}) - ${formatCrores(analytics.mostExpensiveOverseasPlayer.priceLakhs)}`
          : 'N/A',
      ],
      [
        'Highest Spending Team',
        analytics.highestSpendingTeam
          ? `${analytics.highestSpendingTeam.franchiseCode} - ${formatCrores(analytics.highestSpendingTeam.totalSpentLakhs)}`
          : 'N/A',
      ],
      [
        'Most Economical Team',
        analytics.mostEconomicalTeam
          ? `${analytics.mostEconomicalTeam.franchiseCode} (${formatCrores(analytics.mostEconomicalTeam.remainingPurseLakhs)} left)`
          : 'N/A',
      ],
      ['Total Auction Expenditure', formatCrores(analytics.totalAuctionExpenditureLakhs)],
    ];

    autoTable(doc, {
      startY: 76,
      head: [['Auction Metric', 'Result']],
      body: summaryRows,
      theme: 'grid',
      headStyles: { fillColor: [16, 16, 16], textColor: [255, 230, 0] },
    });

    const teamRows = FRANCHISE_CODES.map((code) => {
      const l = snapshot.ledgers[code];
      const totalSpent = l.retainedSpendLakhs + l.retentionDeductionLakhs + l.auctionSpendLakhs;
      return [
        code,
        l.ownerName ?? 'Unclaimed',
        String(l.totalSquadCount),
        `${l.indianCount} / ${l.overseasCount}`,
        formatCrores(totalSpent),
        formatCrores(l.remainingPurseLakhs),
      ];
    });

    const afterSummaryY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
    autoTable(doc, {
      startY: afterSummaryY,
      head: [['Team', 'Manager', 'Squad', 'IND / OS', 'Total Spent', 'Purse Left']],
      body: teamRows,
      theme: 'grid',
      headStyles: { fillColor: [255, 107, 0], textColor: [0, 0, 0] },
    });

    for (const code of participatingTeams) {
      const l = snapshot.ledgers[code];
      if (l.squad.length === 0) continue;
      doc.addPage();
      doc.setFontSize(14);
      doc.text(`${FRANCHISE_MAP[code].name} (${code}) — Squad (${l.totalSquadCount})`, 40, 42);
      autoTable(doc, {
        startY: 56,
        head: [['Player', 'Country', 'Role', 'Type', 'Price']],
        body: l.squad.map((p) => [
          p.fullName,
          p.country,
          p.role ?? 'Unspecified',
          p.acquisitionType.toUpperCase(),
          formatCrores(p.priceLakhs),
        ]),
        theme: 'striped',
        headStyles: { fillColor: [16, 16, 16], textColor: [255, 255, 255] },
      });
    }

    doc.save(`ipl-auction-${snapshot.code}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Header + Export Buttons */}
      <div className="neo-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="neo-badge bg-[#00F5A0] px-2.5 py-1 text-xs text-black">
              AUCTION RESULTS &amp; ANALYTICS
            </span>
            <h2 className="mt-2 font-poster text-3xl uppercase sm:text-4xl">
              FINAL SQUAD COMPARISON
            </h2>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={exportPdf}
              className="neo-btn inline-flex items-center gap-2 bg-[#FFE600] px-4 py-2.5 text-xs text-black"
            >
              <Download className="h-4 w-4" />
              DOWNLOAD PDF REPORT
            </button>
            <a
              href={getCsvExportUrl(snapshot.code)}
              className="neo-btn inline-flex items-center gap-2 bg-[#FF6B00] px-4 py-2.5 text-xs text-black no-underline"
            >
              <FileSpreadsheet className="h-4 w-4" />
              DOWNLOAD CSV
            </a>
          </div>
        </div>

        {/* Highlights Grid */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: 'Most Expensive (Auction)',
              main: analytics.mostExpensiveAuctionPlayer?.fullName ?? 'No auction sales yet',
              sub: analytics.mostExpensiveAuctionPlayer
                ? `${analytics.mostExpensiveAuctionPlayer.franchiseCode} • ${formatCrores(analytics.mostExpensiveAuctionPlayer.priceLakhs)}`
                : '—',
              accent: 'text-[#FFE600]',
            },
            {
              title: 'Cheapest Sold Player',
              main: analytics.cheapestSoldPlayer?.fullName ?? 'No auction sales yet',
              sub: analytics.cheapestSoldPlayer
                ? `${analytics.cheapestSoldPlayer.franchiseCode} • ${formatCrores(analytics.cheapestSoldPlayer.priceLakhs)}`
                : '—',
              accent: 'text-[#00F5A0]',
            },
            {
              title: 'Most Expensive Overseas',
              main: analytics.mostExpensiveOverseasPlayer?.fullName ?? '—',
              sub: analytics.mostExpensiveOverseasPlayer
                ? `${analytics.mostExpensiveOverseasPlayer.franchiseCode} • ${formatCrores(analytics.mostExpensiveOverseasPlayer.priceLakhs)}`
                : '—',
              accent: 'text-[#FF6B00]',
            },
            {
              title: 'Highest Spending Team',
              main: analytics.highestSpendingTeam
                ? FRANCHISE_MAP[analytics.highestSpendingTeam.franchiseCode].name
                : '—',
              sub: analytics.highestSpendingTeam
                ? formatCrores(analytics.highestSpendingTeam.totalSpentLakhs)
                : '—',
              accent: 'text-[#FF2E4C]',
            },
            {
              title: 'Most Economical Team',
              main: analytics.mostEconomicalTeam
                ? FRANCHISE_MAP[analytics.mostEconomicalTeam.franchiseCode].name
                : '—',
              sub: analytics.mostEconomicalTeam
                ? `${formatCrores(analytics.mostEconomicalTeam.remainingPurseLakhs)} left`
                : '—',
              accent: 'text-[#00F5A0]',
            },
            {
              title: 'Total Auction Spend',
              main: formatCrores(analytics.totalAuctionExpenditureLakhs),
              sub: `Combined w/ Retentions: ${formatCrores(analytics.totalCombinedExpenditureLakhs)}`,
              accent: 'text-[#FFE600]',
            },
            {
              title: 'Players Sold (Auction)',
              main: String(analytics.totalPlayersSold),
              sub: `Unsold: ${analytics.totalPlayersUnsold}`,
              accent: 'text-[#00F5A0]',
            },
            {
              title: 'Players Skipped / Unsold',
              main: `${analytics.totalPlayersUnsold + analytics.totalPlayersSkipped}`,
              sub: `${analytics.totalPlayersUnsold} Unsold • ${analytics.totalPlayersSkipped} Skipped`,
              accent: 'text-[#FF6B00]',
            },
          ].map((stat) => (
            <div key={stat.title} className="neo-card-sm p-3.5">
              <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                {stat.title}
              </div>
              <div className={`mt-1 truncate font-display text-base font-bold ${stat.accent}`}>
                {stat.main}
              </div>
              <div className="mt-0.5 font-mono-num text-xs text-[var(--text-muted)]">{stat.sub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Team Comparison Table */}
      <div className="neo-card overflow-x-auto p-5">
        <h3 className="mb-4 flex items-center gap-2 font-display text-lg font-bold uppercase">
          <Trophy className="h-5 w-5 text-[#FFE600]" />
          ALL FRANCHISES SUMMARY LEDGER
        </h3>
        <table className="w-full min-w-[640px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b-[3px] border-black bg-[var(--bg-elevated)] font-display uppercase">
              <th className="p-2.5">Franchise</th>
              <th className="p-2.5">Manager</th>
              <th className="p-2.5">Retained</th>
              <th className="p-2.5">Bought</th>
              <th className="p-2.5">Total Squad</th>
              <th className="p-2.5">IND / OS</th>
              <th className="p-2.5">Total Spent</th>
              <th className="p-2.5">Purse Left</th>
            </tr>
          </thead>
          <tbody>
            {FRANCHISE_CODES.map((code) => {
              const l = snapshot.ledgers[code];
              const totalSpent =
                l.retainedSpendLakhs + l.retentionDeductionLakhs + l.auctionSpendLakhs;
              return (
                <tr key={code} className="border-b border-black/30">
                  <td className="p-2.5">
                    <FranchiseBadge code={code} size="xs" showName />
                  </td>
                  <td className="p-2.5 font-semibold">{l.ownerName ?? '—'}</td>
                  <td className="p-2.5 font-mono-num">{l.retainedCount}</td>
                  <td className="p-2.5 font-mono-num">{l.auctionBoughtCount}</td>
                  <td className="p-2.5 font-mono-num font-bold">
                    {l.totalSquadCount}/{snapshot.settings.maxSquadSize}
                  </td>
                  <td className="p-2.5 font-mono-num">
                    {l.indianCount} / {l.overseasCount}
                  </td>
                  <td className="p-2.5 font-mono-num font-bold text-[#FF6B00]">
                    {formatCrores(totalSpent)}
                  </td>
                  <td className="p-2.5 font-mono-num font-bold text-[#00F5A0]">
                    {formatCrores(l.remainingPurseLakhs)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Participating Franchises Detailed Squad Cards */}
      <div className="grid gap-5 md:grid-cols-2">
        {participatingTeams.map((code) => {
          const l = snapshot.ledgers[code];
          const info = FRANCHISE_MAP[code];
          return (
            <div key={code} className="neo-card overflow-hidden">
              <div
                className="flex items-center justify-between border-b-[3px] border-black px-4 py-3"
                style={{ backgroundColor: info.primaryColor, color: info.textOnPrimary }}
              >
                <div className="flex items-center gap-2">
                  <FranchiseBadge code={code} size="sm" />
                  <div>
                    <div className="font-display text-sm font-bold">{info.name}</div>
                    <div className="text-[11px] opacity-90">
                      {l.ownerName ?? 'CPU'} • {l.totalSquadCount} players ({l.overseasCount} OS)
                    </div>
                  </div>
                </div>
                <div className="border-2 border-black bg-black px-2.5 py-1 font-mono-num text-xs font-bold text-[#00F5A0]">
                  {formatCrores(l.remainingPurseLakhs)} left
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto p-3">
                {l.squad.length === 0 ? (
                  <div className="py-4 text-center text-xs text-[var(--text-muted)]">
                    Empty squad
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {l.squad.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between border-b border-black/20 pb-1 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-bold">{p.fullName}</span>{' '}
                          <span className="text-[10px] text-[var(--text-muted)]">
                            ({p.acquisitionType} • {p.isOverseas ? 'OS' : 'IND'})
                          </span>
                        </div>
                        <span className="ml-2 shrink-0 font-mono-num font-bold text-[#FFE600]">
                          {formatCrores(p.priceLakhs)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
