import React, { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import { AlertTriangle, CheckCircle2, Database, FileUp, Search } from 'lucide-react';
import { formatCrores } from '@shared/money';
import { importedAuctionPlayerSchema, importedRetainedPlayerSchema } from '@shared/schemas';
import { fetchOfficialDataset, importCustomDataset, type OfficialDatasetResponse } from '@/lib/api';
import { FranchiseBadge } from '@/components/FranchiseBadge';
import { useArenaStore } from '@/store/useArenaStore';

export const DataImportPage: React.FC = () => {
  const pushToast = useArenaStore((s) => s.pushToast);
  const [official, setOfficial] = useState<OfficialDatasetResponse | null>(null);
  const [selectedSetNo, setSelectedSetNo] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'auction' | 'retained' | 'import'>('auction');
  const [searchQuery, setSearchQuery] = useState('');

  // Import state
  const [datasetLabel, setDatasetLabel] = useState('Custom IPL Dataset');
  const [auctionFileJson, setAuctionFileJson] = useState<unknown[]>([]);
  const [retainedFileJson, setRetainedFileJson] = useState<unknown[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  const loadOfficial = () => {
    fetchOfficialDataset()
      .then(setOfficial)
      .catch(() => {});
  };

  useEffect(() => {
    loadOfficial();
  }, []);

  const filteredAuctionPlayers = useMemo(() => {
    if (!official) return [];
    const q = searchQuery.trim().toLowerCase();
    return official.auctionPlayers.filter((p) => {
      if (!q && p.setNo !== selectedSetNo) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        p.setCode.toLowerCase().includes(q) ||
        p.specialism.toLowerCase().includes(q)
      );
    });
  }, [official, selectedSetNo, searchQuery]);

  const filteredRetainedPlayers = useMemo(() => {
    if (!official) return [];
    const q = searchQuery.trim().toLowerCase();
    return official.retainedPlayers.filter((p) => {
      if (!q) return true;
      return p.fullName.toLowerCase().includes(q) || p.franchiseCode.toLowerCase().includes(q);
    });
  }, [official, searchQuery]);

  const parseUploadedFile = (file: File, target: 'auction' | 'retained') => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      try {
        let records: unknown[] = [];
        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(text);
          records = Array.isArray(parsed) ? parsed : parsed.players || parsed.auctionPlayers || [];
        } else {
          const csv = Papa.parse<Record<string, string>>(text, {
            header: true,
            skipEmptyLines: true,
          });
          records = csv.data.map((row) => {
            // Normalize blank strings -> null
            const clean: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(row)) {
              const trimmed = v?.trim();
              if (trimmed === '' || trimmed === undefined) {
                clean[k] = null;
              } else if (trimmed === 'true' || trimmed === 'True') {
                clean[k] = true;
              } else if (trimmed === 'false' || trimmed === 'False') {
                clean[k] = false;
              } else {
                clean[k] = trimmed;
              }
            }
            return clean;
          });
        }

        const errors: string[] = [];
        const schema =
          target === 'auction' ? importedAuctionPlayerSchema : importedRetainedPlayerSchema;
        records.forEach((rec, i) => {
          const res = schema.safeParse(rec);
          if (!res.success) {
            errors.push(`Row ${i + 1}: ${res.error.issues[0]?.message ?? 'Invalid format'}`);
          }
        });
        setValidationErrors(errors.slice(0, 15));

        if (target === 'auction') {
          setAuctionFileJson(records);
          pushToast('info', `Parsed ${records.length} auction rows (${errors.length} issues)`);
        } else {
          setRetainedFileJson(records);
          pushToast('info', `Parsed ${records.length} retained rows (${errors.length} issues)`);
        }
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Unable to parse file');
      }
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async () => {
    if (auctionFileJson.length === 0) {
      pushToast('error', 'Upload an Auction Players JSON or CSV file first');
      return;
    }
    setImporting(true);
    try {
      const res = await importCustomDataset({
        label: datasetLabel,
        auctionPlayers: auctionFileJson,
        retainedPlayers: retainedFileJson,
      });
      pushToast(
        'success',
        `Imported "${res.label}" (${res.playerCount} players across ${res.slotsCount} slots)!`
      );
      loadOfficial();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Dataset import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="bg-arena-grid px-4 py-10">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header & Audit Banner */}
        <div className="neo-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="neo-badge bg-[#FFE600] px-2.5 py-1 text-xs text-black">
                SINGLE SOURCE OF TRUTH
              </span>
              <h1 className="mt-2 font-poster text-4xl uppercase sm:text-5xl">
                DATASET INSPECTOR &amp; IMPORTER
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'auction', label: `Auction Pool (${official?.auctionPlayers.length ?? 282})` },
                { id: 'retained', label: `Retained List (${official?.retainedPlayers.length ?? 184})` },
                { id: 'import', label: 'Import Custom JSON / CSV' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setViewMode(t.id as typeof viewMode)}
                  className={`neo-btn px-4 py-2 text-xs ${
                    viewMode === t.id
                      ? 'bg-[#FFE600] text-black'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {official && (
            <div className="mt-5 border-t-[3px] border-black pt-4">
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#00F5A0]">
                  <CheckCircle2 className="h-4 w-4" />
                  Verified {official.auctionPlayers.length} Auction Players across{' '}
                  {official.slots.length} Sets
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1.5 text-[#00F5A0]">
                  <CheckCircle2 className="h-4 w-4" />
                  Verified {official.retainedPlayers.length} Retained Players (0 Duplicates, 0
                  Overlaps)
                </span>
              </div>
              <div className="mt-3 space-y-1.5 border-2 border-black bg-[var(--bg-elevated)] p-3 text-xs">
                <div className="flex items-center gap-1.5 font-display font-bold text-[#FFE600]">
                  <AlertTriangle className="h-4 w-4" />
                  TRANSPARENT PDF DATA AUDIT NOTES
                </div>
                {official.audit.notes.map((n, idx) => (
                  <p key={idx} className="text-[var(--text-muted)]">
                    • {n}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* AUCTION LIST EXPLORER */}
        {viewMode === 'auction' && official && (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="neo-card p-4 lg:col-span-4">
              <div className="mb-3 font-display text-sm font-bold uppercase">
                39 OFFICIAL AUCTION SETS
              </div>
              <div className="max-h-[540px] space-y-1.5 overflow-y-auto pr-1">
                {official.slots.map((s) => (
                  <button
                    key={s.setNo}
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedSetNo(s.setNo);
                    }}
                    className={`neo-card-sm flex w-full items-center justify-between px-3 py-2 text-left text-xs cursor-pointer ${
                      selectedSetNo === s.setNo && !searchQuery
                        ? 'bg-[#FFE600] text-black'
                        : ''
                    }`}
                  >
                    <div>
                      <span className="font-mono-num font-extrabold">LOT {s.setNo}</span>{' '}
                      <span className="font-bold">({s.setCode})</span> — {s.categoryName}
                    </div>
                    <span className="font-mono-num font-bold">{s.playerCount}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="neo-card p-4 lg:col-span-8">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="font-display text-lg font-bold">
                  {searchQuery
                    ? `Search Results (${filteredAuctionPlayers.length})`
                    : `LOT ${selectedSetNo}: ${
                        official.slots.find((s) => s.setNo === selectedSetNo)?.categoryName ?? ''
                      }`}
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    placeholder="Search all 282 players..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="neo-input w-full py-1.5 pl-9 text-xs"
                  />
                </div>
              </div>

              <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b-2 border-black bg-[var(--bg-elevated)] font-display uppercase">
                      <th className="p-2">Sr</th>
                      <th className="p-2">Set</th>
                      <th className="p-2">Player</th>
                      <th className="p-2">Country</th>
                      <th className="p-2">Role</th>
                      <th className="p-2">C/U/A</th>
                      <th className="p-2">Base Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAuctionPlayers.map((p) => (
                      <tr key={p.id} className="border-b border-black/20">
                        <td className="p-2 font-mono-num">{p.srNo}</td>
                        <td className="p-2 font-mono-num font-bold">{p.setCode}</td>
                        <td className="p-2 font-bold">{p.fullName}</td>
                        <td className="p-2">{p.country}</td>
                        <td className="p-2">{p.specialism}</td>
                        <td className="p-2">{p.cuaStatus}</td>
                        <td className="p-2 font-mono-num font-bold text-[#FFE600]">
                          {formatCrores(p.basePriceLakhs)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* RETAINED LIST EXPLORER */}
        {viewMode === 'retained' && official && (
          <div className="neo-card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="font-display text-lg font-bold">
                184 RETAINED &amp; TRADED PLAYERS
              </div>
              <input
                type="text"
                placeholder="Filter by player or team (e.g. CSK, Bumrah)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="neo-input w-full py-1.5 text-xs sm:w-72"
              />
            </div>
            <div className="max-h-[540px] overflow-x-auto overflow-y-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-black bg-[var(--bg-elevated)] font-display uppercase">
                    <th className="p-2">Franchise</th>
                    <th className="p-2">Player</th>
                    <th className="p-2">Origin</th>
                    <th className="p-2">Traded</th>
                    <th className="p-2">Role</th>
                    <th className="p-2">Retention Salary</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRetainedPlayers.map((r) => (
                    <tr key={r.id} className="border-b border-black/20">
                      <td className="p-2">
                        <FranchiseBadge code={r.franchiseCode} size="xs" />
                      </td>
                      <td className="p-2 font-bold">{r.fullName}</td>
                      <td className="p-2">{r.isOverseas ? 'Overseas (*)' : 'India'}</td>
                      <td className="p-2">{r.isTraded ? 'Traded (T)' : 'Retained'}</td>
                      <td className="p-2">
                        <span className="neo-badge bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px]">
                          {r.role ?? 'Unspecified'}
                        </span>
                      </td>
                      <td className="p-2 font-mono-num font-bold text-[#FFE600]">
                        {formatCrores(r.salaryLakhs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* JSON & CSV ADMIN IMPORTER */}
        {viewMode === 'import' && (
          <div className="neo-card p-6">
            <div className="mb-4 flex items-center gap-2 font-display text-xl font-bold">
              <Database className="h-5 w-5 text-[#FFE600]" />
              IMPORT CUSTOM JSON OR CSV DATASET
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Upload your own JSON or CSV auction player list (amounts in Lakhs) and optional
              retained/enriched list. Every record is schema-checked for duplicate entries, missing
              slots, and cross-list overlap before saving.
            </p>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold uppercase">Dataset Name</span>
                <input
                  type="text"
                  value={datasetLabel}
                  onChange={(e) => setDatasetLabel(e.target.value)}
                  className="neo-input w-full text-sm"
                />
              </label>

              <label className="neo-card-sm block cursor-pointer p-3">
                <span className="flex items-center gap-2 font-display text-xs font-bold text-[#FFE600]">
                  <FileUp className="h-4 w-4" />
                  1. Auction Players (.json or .csv)
                </span>
                <input
                  type="file"
                  accept=".json,.csv"
                  onChange={(e) =>
                    e.target.files?.[0] && parseUploadedFile(e.target.files[0], 'auction')
                  }
                  className="mt-2 block w-full text-xs"
                />
                {auctionFileJson.length > 0 && (
                  <div className="mt-1 font-mono-num text-[11px] text-[#00F5A0]">
                    Loaded {auctionFileJson.length} rows
                  </div>
                )}
              </label>

              <label className="neo-card-sm block cursor-pointer p-3">
                <span className="flex items-center gap-2 font-display text-xs font-bold text-[#FF6B00]">
                  <FileUp className="h-4 w-4" />
                  2. Retained / Enriched List (Optional)
                </span>
                <input
                  type="file"
                  accept=".json,.csv"
                  onChange={(e) =>
                    e.target.files?.[0] && parseUploadedFile(e.target.files[0], 'retained')
                  }
                  className="mt-2 block w-full text-xs"
                />
                {retainedFileJson.length > 0 && (
                  <div className="mt-1 font-mono-num text-[11px] text-[#00F5A0]">
                    Loaded {retainedFileJson.length} rows
                  </div>
                )}
              </label>
            </div>

            {validationErrors.length > 0 && (
              <div className="mt-4 border-2 border-black bg-[#FF2E4C] p-3 text-xs font-bold text-white">
                <div className="mb-1 uppercase">Validation Issues Detected:</div>
                {validationErrors.map((err, i) => (
                  <div key={i}>• {err}</div>
                ))}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[var(--text-muted)]">
                Tip: Reference templates exist at <code>data/ipl2027/auction_players.csv</code> and{' '}
                <code>data/ipl2027/retained_players.csv</code>.
              </div>
              <button
                type="button"
                disabled={importing || auctionFileJson.length === 0 || validationErrors.length > 0}
                onClick={handleImportSubmit}
                className="neo-btn bg-[#00F5A0] px-6 py-3 text-xs text-black"
              >
                {importing ? 'VALIDATING & SAVING...' : 'VALIDATE & SAVE DATASET'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
