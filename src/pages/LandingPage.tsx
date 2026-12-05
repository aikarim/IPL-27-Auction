import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Database,
  FileDown,
  Gavel,
  Globe2,
  Layers,
  Radio,
  ShieldCheck,
  Sparkles,
  Timer,
  Trophy,
  Users,
  Volume2,
} from 'lucide-react';
import { IPL_FRANCHISES } from '@shared/franchises';
import { formatCrores } from '@shared/money';
import type { RoomSummary } from '@shared/types';
import { FranchiseBadge } from '@/components/FranchiseBadge';
import { fetchOfficialDataset, listPublicRooms, type OfficialDatasetResponse } from '@/lib/api';

export const LandingPage: React.FC = () => {
  const [datasetInfo, setDatasetInfo] = useState<OfficialDatasetResponse | null>(null);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);

  useEffect(() => {
    fetchOfficialDataset()
      .then(setDatasetInfo)
      .catch(() => {});
    listPublicRooms()
      .then(setPublicRooms)
      .catch(() => {});
  }, []);

  return (
    <div className="bg-arena-grid">
      {/* Live Broadcast Ticker Strip */}
      <div className="overflow-hidden border-b-[3px] border-black bg-[#FFE600] py-2 text-black">
        <div className="animate-marquee font-display text-xs font-bold uppercase tracking-widest">
          {Array.from({ length: 4 }).map((_, i) => (
            <span key={i} className="mx-6 inline-flex items-center gap-4">
              <span>⚡ IPL AUCTION ARENA</span>
              <span>•</span>
              <span>282 VERIFIED AUCTION PLAYERS</span>
              <span>•</span>
              <span>39 OFFICIAL SETS (BA1 → UAL9)</span>
              <span>•</span>
              <span>184 RETAINED PLAYERS &amp; DEDUCTIONS</span>
              <span>•</span>
              <span>REAL-TIME AUTHORITATIVE BIDDING</span>
              <span>•</span>
            </span>
          ))}
        </div>
      </div>

      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b-[3px] border-black px-4 py-14 sm:py-20">
        {/* Animated Cricket & Auction Background Elements */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-25" aria-hidden="true">
          <motion.div
            animate={{ y: [0, -18, 0], rotate: [0, 8, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute right-[8%] top-10 hidden h-28 w-28 items-center justify-center border-[3px] border-black bg-[#FF2E4C] shadow-[6px_6px_0px_#000] lg:flex"
          >
            <svg viewBox="0 0 64 64" className="h-16 w-16" fill="none">
              <circle cx="32" cy="32" r="24" fill="#FF2E4C" stroke="#000" strokeWidth="4" />
              <path d="M16 20C28 28 36 36 48 44" stroke="#FFE600" strokeWidth="3" strokeDasharray="4 4" />
              <path d="M20 14C32 22 40 30 52 38" stroke="#FFFFFF" strokeWidth="2.5" strokeDasharray="3 3" />
            </svg>
          </motion.div>

          <motion.div
            animate={{ y: [0, 14, 0], rotate: [-6, 4, -6] }}
            transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute bottom-8 right-[18%] hidden h-24 w-24 items-center justify-center border-[3px] border-black bg-[#FFE600] shadow-[5px_5px_0px_#000] md:flex"
          >
            <Gavel className="h-12 w-12 text-black" />
          </motion.div>

          <motion.div
            animate={{ x: [0, 16, 0] }}
            transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute left-[4%] bottom-10 hidden h-16 w-40 border-[3px] border-black bg-[#FF6B00] shadow-[4px_4px_0px_#000] xl:block"
          />
        </div>

        <div className="relative z-10 mx-auto max-w-7xl">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="mb-5 inline-flex items-center gap-2 border-[2.5px] border-black bg-[#FF6B00] px-3.5 py-1.5 font-display text-xs font-bold uppercase text-black shadow-[3px_3px_0px_#000]">
                <Radio className="h-4 w-4 animate-pulse" />
                MULTIPLAYER LIVE AUCTION SIMULATOR • 2–10 PLAYERS + SPECTATORS
              </div>

              <h1 className="font-poster text-5xl leading-[0.95] tracking-tight text-[var(--text-primary)] sm:text-7xl xl:text-8xl">
                BUILD YOUR{' '}
                <span className="inline-block border-[3px] border-black bg-[#FFE600] px-3 py-0.5 text-black shadow-[6px_6px_0px_#000]">
                  DREAM IPL
                </span>{' '}
                TEAM.
              </h1>

              <p className="mt-5 max-w-2xl font-display text-xl font-bold text-[var(--text-muted)] sm:text-2xl">
                Bid smart. Build your squad. Beat your friends.
              </p>

              <div className="mt-8 flex flex-wrap gap-4">
                <Link
                  to="/rooms?mode=create"
                  className="neo-btn inline-flex items-center gap-2.5 bg-[#FFE600] px-7 py-4 text-base text-black no-underline"
                >
                  <Gavel className="h-5 w-5" />
                  CREATE AUCTION ROOM
                  <ArrowRight className="h-5 w-5" />
                </Link>
                <Link
                  to="/rooms?mode=join"
                  className="neo-btn inline-flex items-center gap-2.5 bg-[#FF2E4C] px-7 py-4 text-base text-white no-underline"
                >
                  <Users className="h-5 w-5" />
                  JOIN A ROOM
                </Link>
              </div>

              {/* Verified Dataset Pill Strip */}
              <div className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  {
                    value: datasetInfo ? String(datasetInfo.auctionPlayers.length) : '282',
                    label: 'AUCTION PLAYERS',
                    bg: 'bg-[var(--bg-secondary)]',
                  },
                  {
                    value: datasetInfo ? String(datasetInfo.slots.length) : '39',
                    label: 'OFFICIAL SETS',
                    bg: 'bg-[var(--bg-secondary)]',
                  },
                  {
                    value: datasetInfo ? String(datasetInfo.retainedPlayers.length) : '184',
                    label: 'RETAINED STARS',
                    bg: 'bg-[var(--bg-secondary)]',
                  },
                  {
                    value: '₹130 Cr',
                    label: '2027 CAP / PRESETS',
                    bg: 'bg-[var(--bg-secondary)]',
                  },
                ].map((stat) => (
                  <div key={stat.label} className={`neo-card-sm p-3 ${stat.bg}`}>
                    <div className="font-mono-num text-2xl font-extrabold text-[#FFE600]">
                      {stat.value}
                    </div>
                    <div className="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Broadcast Preview Card */}
            <div className="lg:col-span-5">
              <div className="neo-card p-5 sm:p-6">
                <div className="flex items-center justify-between border-b-[3px] border-black pb-3">
                  <span className="neo-badge bg-[#FF2E4C] px-2.5 py-1 text-xs text-white">
                    LIVE ARENA LOBBIES
                  </span>
                  <Link
                    to="/rooms"
                    className="font-display text-xs font-bold uppercase text-[#FFE600] underline"
                  >
                    View All Rooms →
                  </Link>
                </div>

                {publicRooms.length === 0 ? (
                  <div className="my-5 border-[2.5px] border-dashed border-[#4c4c43] bg-[var(--bg-elevated)] p-6 text-center">
                    <Sparkles className="mx-auto mb-2 h-8 w-8 text-[#FFE600]" />
                    <div className="font-display text-base font-bold">
                      No Public Rooms Open Right Now
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Launch a public or private room and invite up to 9 friends to battle on the
                      IPL 2027 Auction List.
                    </p>
                    <Link
                      to="/rooms?mode=create"
                      className="neo-btn mt-4 inline-flex items-center gap-2 bg-[#FF6B00] px-4 py-2 text-xs text-black no-underline"
                    >
                      Start First Room
                    </Link>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {publicRooms.slice(0, 3).map((room) => (
                      <div
                        key={room.code}
                        className="neo-card-sm flex items-center justify-between gap-3 p-3"
                      >
                        <div>
                          <div className="font-display text-sm font-bold">{room.name}</div>
                          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                            Host: {room.hostName} • Code:{' '}
                            <span className="font-mono-num font-bold text-[#FFE600]">
                              {room.code}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="neo-badge bg-[var(--bg-secondary)] px-2 py-0.5 font-mono-num text-[11px]">
                            {room.participantCount}/{room.maxParticipants}
                          </span>
                          <Link
                            to={`/room/${room.code}`}
                            className="neo-btn bg-[#00F5A0] px-3 py-1.5 text-xs text-black no-underline"
                          >
                            {room.phase === 'waiting' ? 'JOIN' : 'WATCH'}
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-2 gap-3 border-t-[2.5px] border-black pt-4 text-xs">
                  <div className="bg-[var(--bg-elevated)] p-2.5 border-2 border-black">
                    <div className="font-display font-bold text-[#00F5A0]">SERVER SYNCED CLOCK</div>
                    <div className="mt-0.5 text-[var(--text-muted)]">
                      Zero race conditions, locked purses
                    </div>
                  </div>
                  <div className="bg-[var(--bg-elevated)] p-2.5 border-2 border-black">
                    <div className="font-display font-bold text-[#FFE600]">PDF + CSV REPORTS</div>
                    <div className="mt-0.5 text-[var(--text-muted)]">
                      Full squad exports &amp; analytics
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW TO PLAY */}
      <section className="border-b-[3px] border-black px-4 py-14">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="neo-badge bg-[#FFE600] px-2.5 py-1 text-xs text-black">
                STEP-BY-STEP PLAYBOOK
              </span>
              <h2 className="mt-3 font-poster text-4xl uppercase sm:text-5xl">HOW TO PLAY</h2>
            </div>
            <p className="max-w-md text-sm font-medium text-[var(--text-muted)]">
              Host a private room with an invite link or open a public room for anyone to join.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {[
              {
                step: '01',
                title: 'CREATE OR JOIN ROOM',
                desc: 'Configure timer, purse, bid slabs, and retention mode. Share the 6-letter code or join a public lobby.',
                accent: 'bg-[#FFE600] text-black',
              },
              {
                step: '02',
                title: 'CLAIM AN IPL FRANCHISE',
                desc: 'Pick 1 of the 10 iconic franchises (or randomize). Inspect your official IPL 2027 retained squad & purse.',
                accent: 'bg-[#FF6B00] text-black',
              },
              {
                step: '03',
                title: 'BID LOT BY LOT IN REAL TIME',
                desc: 'Players appear randomly within each of the 39 official sets. Watch the live timer, raise bids, or set an auto-bid ceiling.',
                accent: 'bg-[#FF2E4C] text-white',
              },
              {
                step: '04',
                title: 'REOPEN UNSOLD & COMPARE',
                desc: 'Run an accelerated final round on unsold/skipped stars, compare squads, and download official PDF & CSV reports.',
                accent: 'bg-[#00F5A0] text-black',
              },
            ].map((item) => (
              <div key={item.step} className="neo-card flex flex-col justify-between p-5">
                <div>
                  <span
                    className={`inline-block border-2 border-black px-2.5 py-1 font-mono-num text-sm font-extrabold shadow-[2px_2px_0px_#000] ${item.accent}`}
                  >
                    STEP {item.step}
                  </span>
                  <h3 className="mt-4 font-display text-xl font-bold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AUCTION RULES OVERVIEW */}
      <section className="border-b-[3px] border-black bg-[var(--bg-secondary)] px-4 py-14">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8">
            <span className="neo-badge bg-[#FF6B00] px-2.5 py-1 text-xs text-black">
              RULEBOOK &amp; INTEGRITY
            </span>
            <h2 className="mt-3 font-poster text-4xl uppercase sm:text-5xl">
              AUCTION RULES OVERVIEW
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <div className="neo-card-sm p-5">
              <div className="flex items-center gap-2 font-display text-lg font-bold text-[#FFE600]">
                <ShieldCheck className="h-5 w-5" />
                SQUAD &amp; PURSE LIMITS
              </div>
              <ul className="mt-3 space-y-2 text-sm text-[var(--text-muted)]">
                <li>• Configurable purse (₹130 Cr official 2027 Retained preset or ₹120 Cr Fresh Mega preset)</li>
                <li>• Max squad size: <strong>25 players</strong> (including retained)</li>
                <li>• Max overseas players: <strong>8 players</strong> (including retained)</li>
                <li>• Min squad target: <strong>18 players</strong> with optional mandatory reserve guard</li>
              </ul>
            </div>

            <div className="neo-card-sm p-5">
              <div className="flex items-center gap-2 font-display text-lg font-bold text-[#FF6B00]">
                <Gavel className="h-5 w-5" />
                BID INCREMENT LADDER
              </div>
              <ul className="mt-3 space-y-2 text-sm text-[var(--text-muted)]">
                <li>• Opening bid starts strictly at player&apos;s dataset base price</li>
                <li>• Below ₹1.00 Cr → <strong className="font-mono-num">+₹0.05 Cr</strong></li>
                <li>• ₹1.00 Cr to ₹1.99 Cr → <strong className="font-mono-num">+₹0.10 Cr</strong></li>
                <li>• ₹2.00 Cr to ₹4.99 Cr → <strong className="font-mono-num">+₹0.20 Cr</strong></li>
                <li>• ₹5.00 Cr and above → <strong className="font-mono-num">+₹0.25 Cr</strong></li>
              </ul>
            </div>

            <div className="neo-card-sm p-5">
              <div className="flex items-center gap-2 font-display text-lg font-bold text-[#00F5A0]">
                <Layers className="h-5 w-5" />
                SLOT ORDER &amp; RETENTIONS
              </div>
              <ul className="mt-3 space-y-2 text-sm text-[var(--text-muted)]">
                <li>• All 39 IPL 2027 sets run strictly in original order (BA1 → UAL9)</li>
                <li>• Players are shuffled once inside each set without mixing sets</li>
                <li>• Retained players &amp; official retention deductions auto-apply once</li>
                <li>• Host can Skip Slot, Pause/Resume, and Reopen Unsold/Skipped players</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 10 IPL FRANCHISES SHOWCASE */}
      <section className="border-b-[3px] border-black px-4 py-14">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="neo-badge bg-[#FF2E4C] px-2.5 py-1 text-xs text-white">
                THE 10 CONTENDERS
              </span>
              <h2 className="mt-3 font-poster text-4xl uppercase sm:text-5xl">
                IPL FRANCHISE SHOWCASE
              </h2>
            </div>
            <p className="max-w-md text-sm text-[var(--text-muted)]">
              Live official IPL 2027 retention counts and available salary caps out of ₹130.00 Cr.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {IPL_FRANCHISES.map((team) => {
              const summary = datasetInfo?.audit.teamSummaries[team.code];
              return (
                <div key={team.code} className="neo-card overflow-hidden">
                  <div
                    className="h-3 w-full border-b-[3px] border-black"
                    style={{ backgroundColor: team.primaryColor }}
                  />
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <FranchiseBadge code={team.code} size="md" />
                      {team.titles > 0 && (
                        <span className="inline-flex items-center gap-1 border-2 border-black bg-[#FFE600] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-black">
                          <Trophy className="h-3 w-3" /> {team.titles}x
                        </span>
                      )}
                    </div>
                    <h3 className="mt-3 font-display text-base font-bold leading-snug">
                      {team.name}
                    </h3>
                    <p className="text-xs font-medium text-[var(--text-muted)]">
                      {team.city} • &ldquo;{team.motto}&rdquo;
                    </p>

                    {summary && (
                      <div className="mt-3 grid grid-cols-2 gap-1.5 border-t-2 border-black pt-3 font-mono-num text-[11px]">
                        <div>
                          <div className="text-[var(--text-muted)]">Retained</div>
                          <div className="font-bold">
                            {summary.retainedCount} ({summary.overseasCount} OS)
                          </div>
                        </div>
                        <div>
                          <div className="text-[var(--text-muted)]">Cap Left</div>
                          <div className="font-bold text-[#00F5A0]">
                            {formatCrores(summary.salaryCapAvailableLakhs)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FEATURES GRID */}
      <section className="px-4 py-14">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8">
            <span className="neo-badge bg-[#00F5A0] px-2.5 py-1 text-xs text-black">
              BUILT FOR COMPETITIVE PLAY
            </span>
            <h2 className="mt-3 font-poster text-4xl uppercase sm:text-5xl">ARENA FEATURES</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Timer,
                title: 'Server-Synced Countdown',
                desc: 'Authoritative UTC timer prevents clock skew, double purchases, and late-bid race conditions.',
              },
              {
                icon: Volume2,
                title: 'Broadcast Sound Engine',
                desc: 'Synthesized gavel slams, outbid alerts, ticking countdowns, and volume sliders with instant mute.',
              },
              {
                icon: Globe2,
                title: 'Spectator Mode & Reconnect',
                desc: 'Friends can spectate live rooms without claiming a team, and disconnected players resume cleanly.',
              },
              {
                icon: Database,
                title: 'JSON & CSV Data Importer',
                desc: 'Inspect the 282-player IPL 2027 dataset or import custom auction & enrichment CSV/JSON files.',
              },
              {
                icon: Award,
                title: 'Accelerated Unsold Round',
                desc: 'Bring back unsold or skipped players at the end of regular sets with full budget & squad validation.',
              },
              {
                icon: FileDown,
                title: 'PDF & CSV Squad Reports',
                desc: 'Compare all 10 franchises post-auction and export formatted PDF summaries or raw CSV sheets.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="neo-card-sm flex items-start gap-4 p-5">
                  <div className="shrink-0 border-2 border-black bg-[#FFE600] p-2.5 text-black shadow-[2px_2px_0px_#000]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold">{feat.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      {feat.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
