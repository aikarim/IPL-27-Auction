import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  FastForward,
  Flame,
  Gavel,
  Pause,
  Play,
  ShieldAlert,
  SkipForward,
  Square,
  Timer,
  Zap,
} from 'lucide-react';
import { formatCrores, croresToLakhs, getBidIncrementLakhs } from '@shared/money';
import { evaluateBidEligibility } from '@shared/rules';
import type { RoomParticipant, RoomStateSnapshot } from '@shared/types';
import { ConfirmModal } from '@/components/ConfirmModal';
import { FranchiseBadge } from '@/components/FranchiseBadge';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { useArenaStore } from '@/store/useArenaStore';
import { soundEngine } from '@/utils/soundEngine';

interface AuctionStageProps {
  snapshot: RoomStateSnapshot;
  me: RoomParticipant;
}

export const AuctionStage: React.FC<AuctionStageProps> = ({ snapshot, me }) => {
  const sendWs = useArenaStore((s) => s.sendWs);
  const clockOffsetMs = useArenaStore((s) => s.clockOffsetMs);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmSkipOpen, setConfirmSkipOpen] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [autoBidInputCr, setAutoBidInputCr] = useState('');
  const lastTickSecRef = useRef<number | null>(null);

  // Smooth 100ms UI countdown synchronized with server clock offset
  useEffect(() => {
    const iv = setInterval(() => {
      setNowMs(Date.now());
    }, 100);
    return () => clearInterval(iv);
  }, []);

  const serverNow = nowMs + clockOffsetMs;
  const remainingMs =
    snapshot.phase === 'paused'
      ? snapshot.pausedRemainingMs ?? 0
      : snapshot.timerEndsAt
        ? Math.max(0, snapshot.timerEndsAt - serverNow)
        : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const totalSec = snapshot.settings.timerDurationSec;
  const timerPct =
    snapshot.phase === 'bidding' || snapshot.phase === 'paused'
      ? Math.max(0, Math.min(100, (remainingMs / (totalSec * 1000)) * 100))
      : 0;

  // Countdown tick & urgent warning audio cues (once per second)
  useEffect(() => {
    if (snapshot.phase !== 'bidding' || !snapshot.timerEndsAt) {
      lastTickSecRef.current = null;
      return;
    }
    if (remainingSec <= 0 || remainingSec > 10) return;
    if (lastTickSecRef.current !== remainingSec) {
      lastTickSecRef.current = remainingSec;
      if (remainingSec <= 5) {
        soundEngine.playFinalWarning();
      } else {
        soundEngine.playTick();
      }
    }
  }, [remainingSec, snapshot.phase, snapshot.timerEndsAt]);

  const currentSlot = useMemo(
    () => snapshot.slots.find((s) => s.setNo === snapshot.currentSlotNo) ?? null,
    [snapshot.slots, snapshot.currentSlotNo]
  );

  const slotRemainingCount = useMemo(() => {
    if (snapshot.currentSlotNo === null) {
      return snapshot.pool.filter((p) => p.isAccelerated && (p.status === 'pending' || p.status === 'active')).length;
    }
    return snapshot.pool.filter(
      (p) => p.setNo === snapshot.currentSlotNo && !p.isAccelerated && (p.status === 'pending' || p.status === 'active')
    ).length;
  }, [snapshot.pool, snapshot.currentSlotNo]);

  const currentPlayer = snapshot.currentPlayerId
    ? snapshot.playersById[snapshot.currentPlayerId] ?? null
    : null;

  const eligibility = evaluateBidEligibility({ snapshot, participant: me });
  const myLedger = me.franchiseCode ? snapshot.ledgers[me.franchiseCode] : null;
  const myAutoMax = snapshot.autoBidLimits[me.id] ?? null;
  const iPassed = snapshot.passedParticipantIds.includes(me.id);

  const activeParticipants = snapshot.participants.filter((p) => !p.isSpectator && p.franchiseCode);

  const nextStepIncLakhs =
    snapshot.currentBidLakhs === null
      ? currentPlayer
        ? getBidIncrementLakhs(currentPlayer.basePriceLakhs, snapshot.settings.incrementSlabs)
        : 25
      : getBidIncrementLakhs(snapshot.currentBidLakhs, snapshot.settings.incrementSlabs);

  const quickJump2 =
    eligibility.nextBidLakhs !== null ? eligibility.nextBidLakhs + nextStepIncLakhs : null;
  const quickJump5 =
    eligibility.nextBidLakhs !== null ? eligibility.nextBidLakhs + nextStepIncLakhs * 3 : null;

  const recentLogs = snapshot.transactions.slice(-8).reverse();

  return (
    <div className="space-y-4">
      {/* FULL-SCREEN SLOT / CATEGORY INTRO OVERLAY */}
      <AnimatePresence>
        {snapshot.phase === 'slot_intro' && currentSlot && (
          <motion.div
            key={`slot-intro-${currentSlot.setNo}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.03 }}
            className="neo-card border-[4px] border-[#FFE600] bg-[#101010] p-8 text-center text-white"
          >
            <div className="inline-block border-[3px] border-black bg-[#FFE600] px-4 py-1 font-mono-num text-sm font-extrabold text-black shadow-[4px_4px_0px_#000]">
              LOT {currentSlot.setNo} OF {snapshot.slots.length} • CODE: {currentSlot.setCode}
            </div>
            <h2 className="mt-5 font-poster text-4xl uppercase tracking-wide text-[#FFE600] sm:text-6xl">
              {currentSlot.categoryName}
            </h2>
            <div className="mt-6 flex flex-wrap justify-center gap-4">
              <div className="neo-card-sm bg-[#1B1B1B] px-6 py-3">
                <div className="text-xs font-bold uppercase text-[#B3B3A8]">Players in Lot</div>
                <div className="font-mono-num text-3xl font-extrabold text-white">
                  {currentSlot.playerCount}
                </div>
              </div>
              <div className="neo-card-sm bg-[#1B1B1B] px-6 py-3">
                <div className="text-xs font-bold uppercase text-[#B3B3A8]">Remaining</div>
                <div className="font-mono-num text-3xl font-extrabold text-[#00F5A0]">
                  {slotRemainingCount}
                </div>
              </div>
            </div>
            <p className="mt-5 text-xs font-bold uppercase tracking-widest text-[#B3B3A8]">
              Order randomized inside this slot • Preparing auction block...
            </p>
            {me.isHost && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'ENTER_SLOT_NOW' })}
                className="neo-btn mt-6 inline-flex items-center gap-2 bg-[#00F5A0] px-6 py-3 text-sm text-black"
              >
                <FastForward className="h-4 w-4" />
                START LOT IMMEDIATELY
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* TOP STATUS & HOST CONTROL STRIP */}
      <div className="neo-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {currentSlot ? (
            <>
              <span className="neo-badge bg-[#FFE600] px-2.5 py-1 text-xs text-black">
                LOT {currentSlot.setNo}/{snapshot.slots.length} ({currentSlot.setCode})
              </span>
              <span className="font-display text-sm font-bold">{currentSlot.categoryName}</span>
              <span className="neo-badge bg-[var(--bg-elevated)] px-2 py-0.5 font-mono-num text-[11px]">
                {slotRemainingCount} left in lot
              </span>
            </>
          ) : (
            <span className="neo-badge bg-[#FF6B00] px-2.5 py-1 text-xs text-black">
              ⚡ ACCELERATED UNSOLD ROUND ({slotRemainingCount} left)
            </span>
          )}
          {snapshot.phase === 'paused' && (
            <span className="neo-badge animate-pulse bg-[#FF2E4C] px-2.5 py-1 text-xs text-white">
              PAUSED BY HOST
            </span>
          )}
        </div>

        {me.isHost && (
          <div className="flex flex-wrap items-center gap-2">
            {snapshot.phase === 'paused' ? (
              <button
                type="button"
                onClick={() => sendWs({ type: 'RESUME_AUCTION' })}
                className="neo-btn inline-flex items-center gap-1.5 bg-[#00F5A0] px-3 py-1.5 text-xs text-black"
              >
                <Play className="h-3.5 w-3.5" /> Resume
              </button>
            ) : (
              (snapshot.phase === 'bidding' || snapshot.phase === 'slot_intro') && (
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'PAUSE_AUCTION' })}
                  className="neo-btn inline-flex items-center gap-1.5 bg-[#FFE600] px-3 py-1.5 text-xs text-black"
                >
                  <Pause className="h-3.5 w-3.5" /> Pause
                </button>
              )
            )}

            {currentSlot && (
              <button
                type="button"
                onClick={() => setConfirmSkipOpen(true)}
                className="neo-btn inline-flex items-center gap-1.5 bg-[#FF6B00] px-3 py-1.5 text-xs text-black"
              >
                <SkipForward className="h-3.5 w-3.5" /> Skip Slot
              </button>
            )}

            <button
              type="button"
              onClick={() => setConfirmEndOpen(true)}
              className="neo-btn inline-flex items-center gap-1.5 bg-[#FF2E4C] px-3 py-1.5 text-xs text-white"
            >
              <Square className="h-3.5 w-3.5" /> End Auction
            </button>
          </div>
        )}
      </div>

      {/* BROADCAST 3-COLUMN STAGE: LEFT PLAYER PROFILE | CENTER STAGE | RIGHT FRANCHISE LEDGER */}
      {currentPlayer && snapshot.phase !== 'slot_intro' && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* LEFT PANEL: CURRENT PLAYER INFO */}
          <div className="neo-card flex flex-col justify-between p-4 lg:col-span-4">
            <div>
              <div className="mb-3 flex items-center justify-between border-b-2 border-black pb-2">
                <span className="neo-badge bg-[#FF6B00] px-2 py-0.5 text-[10px] text-black">
                  SR #{currentPlayer.srNo} • {currentPlayer.cuaStatus}
                </span>
                <span
                  className={`neo-badge px-2 py-0.5 text-[10px] ${
                    currentPlayer.isOverseas
                      ? 'bg-[#FF2E4C] text-white'
                      : 'bg-[#0057E2] text-white'
                  }`}
                >
                  {currentPlayer.country.toUpperCase()}
                </span>
              </div>

              <div className="flex items-start gap-4">
                <PlayerAvatar
                  fullName={currentPlayer.fullName}
                  country={currentPlayer.country}
                  isOverseas={currentPlayer.isOverseas}
                  role={currentPlayer.specialism}
                  teamHint={currentPlayer.ipl2026Team}
                  imageUrl={currentPlayer.imageUrl}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-poster text-2xl uppercase leading-tight sm:text-3xl">
                    {currentPlayer.fullName}
                  </h2>
                  <div className="mt-1 inline-block border-2 border-black bg-[#FFE600] px-2 py-0.5 font-display text-xs font-bold text-black">
                    {currentPlayer.specialism}
                  </div>
                  <div className="mt-2.5 space-y-1 text-xs font-medium text-[var(--text-muted)]">
                    <div>
                      Age: <strong className="text-[var(--text-primary)]">{currentPlayer.age ?? '—'}</strong>
                      {currentPlayer.dob ? ` (${currentPlayer.dob})` : ''}
                    </div>
                    {currentPlayer.stateAssociation && (
                      <div>
                        Assoc: <strong className="text-[var(--text-primary)]">{currentPlayer.stateAssociation}</strong>
                      </div>
                    )}
                    <div>
                      Bat: <strong className="text-[var(--text-primary)]">{currentPlayer.battingStyle ?? '—'}</strong>
                    </div>
                    <div>
                      Bowl: <strong className="text-[var(--text-primary)]">{currentPlayer.bowlingStyle ?? '—'}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Career Caps */}
              <div className="mt-4 grid grid-cols-4 gap-1.5 text-center">
                {[
                  ['TEST', currentPlayer.testCaps],
                  ['ODI', currentPlayer.odiCaps],
                  ['T20I', currentPlayer.t20Caps],
                  ['IPL', currentPlayer.iplCaps],
                ].map(([label, val]) => (
                  <div key={String(label)} className="neo-card-sm py-2">
                    <div className="text-[10px] font-bold text-[var(--text-muted)]">{label}</div>
                    <div className="font-mono-num text-sm font-extrabold">{val ?? '—'}</div>
                  </div>
                ))}
              </div>

              {currentPlayer.ipl2026Team && (
                <div className="mt-3 flex items-center justify-between border-2 border-black bg-[var(--bg-elevated)] px-3 py-2 text-xs">
                  <span className="font-bold text-[var(--text-muted)]">IPL 2026 Franchise:</span>
                  <span className="font-display font-bold">
                    {currentPlayer.ipl2026Team} ({currentPlayer.ipl2026Matches ?? 0} matches)
                  </span>
                </div>
              )}
            </div>

            {/* Base & Live Leader summary inside left panel */}
            <div className="mt-4 grid grid-cols-2 gap-2 border-t-2 border-black pt-3">
              <div className="neo-card-sm p-2.5">
                <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Base Price
                </div>
                <div className="font-mono-num text-lg font-extrabold text-[#FFE600]">
                  {formatCrores(currentPlayer.basePriceLakhs)}
                </div>
              </div>
              <div className="neo-card-sm p-2.5">
                <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Highest Bidder
                </div>
                <div className="mt-0.5">
                  {snapshot.highestBidderFranchise ? (
                    <FranchiseBadge code={snapshot.highestBidderFranchise} size="xs" />
                  ) : (
                    <span className="font-display text-xs font-bold text-[var(--text-muted)]">
                      NO BIDS YET
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* CENTER PANEL: ANIMATED STAGE, LIVE BID, TIMER, SOLD/UNSOLD, BID HISTORY */}
          <div className="neo-card relative flex flex-col justify-between overflow-hidden p-5 lg:col-span-4">
            {/* SOLD / UNSOLD DRAMATIC OVERLAY */}
            <AnimatePresence>
              {(snapshot.phase === 'sold_reveal' || snapshot.phase === 'unsold_reveal') && (
                <motion.div
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className={`absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center ${
                    snapshot.phase === 'sold_reveal'
                      ? 'bg-[#00F5A0] text-black'
                      : 'bg-[#FF2E4C] text-white'
                  }`}
                >
                  <Gavel className="mb-3 h-16 w-16 animate-bounce" />
                  <div className="font-poster text-6xl uppercase tracking-wider">
                    {snapshot.phase === 'sold_reveal' ? 'SOLD!' : 'UNSOLD'}
                  </div>
                  <div className="mt-2 font-display text-2xl font-bold">
                    {currentPlayer.fullName}
                  </div>
                  {snapshot.phase === 'sold_reveal' &&
                    snapshot.highestBidderFranchise &&
                    snapshot.currentBidLakhs !== null && (
                      <div className="mt-4 flex flex-col items-center gap-2">
                        <FranchiseBadge
                          code={snapshot.highestBidderFranchise}
                          size="lg"
                          showName
                        />
                        <div className="mt-1 border-[3px] border-black bg-[#FFE600] px-5 py-2 font-mono-num text-3xl font-extrabold text-black shadow-[4px_4px_0px_#000]">
                          {formatCrores(snapshot.currentBidLakhs)}
                        </div>
                      </div>
                    )}
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              {/* Countdown Timer */}
              <div className="mb-4">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-display text-xs font-bold uppercase text-[var(--text-muted)]">
                    <Timer className="h-4 w-4" />
                    Hammer Countdown
                  </span>
                  <span
                    className={`font-mono-num text-3xl font-extrabold ${
                      remainingSec <= 5
                        ? 'animate-pulse text-[#FF2E4C]'
                        : remainingSec <= 10
                          ? 'text-[#FF6B00]'
                          : 'text-[#00F5A0]'
                    }`}
                  >
                    {remainingSec}s
                  </span>
                </div>
                <div className="h-4 w-full overflow-hidden border-[2.5px] border-black bg-[var(--bg-elevated)]">
                  <div
                    className={`h-full transition-all duration-100 ${
                      remainingSec <= 5
                        ? 'bg-[#FF2E4C]'
                        : remainingSec <= 10
                          ? 'bg-[#FF6B00]'
                          : 'bg-[#00F5A0]'
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>

              {/* Animated Live Bid Card */}
              <motion.div
                key={`${currentPlayer.id}-${snapshot.currentBidLakhs ?? 'base'}`}
                initial={{ scale: 0.97, y: 4 }}
                animate={{ scale: 1, y: 0 }}
                className="border-[3px] border-black bg-[#101010] p-5 text-center text-white shadow-[5px_5px_0px_#000]"
              >
                <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#FFE600]">
                  {snapshot.currentBidLakhs !== null ? 'CURRENT HIGHEST BID' : 'OPENING BASE PRICE'}
                </div>
                <div className="mt-1 font-mono-num text-5xl font-extrabold tracking-tight text-white sm:text-6xl">
                  {formatCrores(snapshot.currentBidLakhs ?? currentPlayer.basePriceLakhs)}
                </div>
                <div className="mt-3 flex items-center justify-center gap-2">
                  {snapshot.highestBidderFranchise ? (
                    <div className="inline-flex items-center gap-2 border-2 border-black bg-[#FFE600] px-3 py-1 text-black">
                      <FranchiseBadge code={snapshot.highestBidderFranchise} size="xs" />
                      <span className="font-display text-xs font-bold">
                        {
                          snapshot.participants.find(
                            (p) => p.id === snapshot.highestBidderParticipantId
                          )?.displayName
                        }
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs font-bold uppercase text-[#B3B3A8]">
                      Awaiting Opening Paddle...
                    </span>
                  )}
                </div>
              </motion.div>
            </div>

            {/* Live Bid History */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase text-[var(--text-muted)]">
                <span>Live Bid History ({snapshot.currentPlayerBids.length})</span>
                {snapshot.currentBidLakhs !== null && (
                  <span className="font-mono-num text-[#FFE600]">
                    Next +{formatCrores(nextStepIncLakhs)}
                  </span>
                )}
              </div>
              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {snapshot.currentPlayerBids.length === 0 ? (
                  <div className="border-2 border-dashed border-[#44443d] p-4 text-center text-xs text-[var(--text-muted)]">
                    No bids placed yet on {currentPlayer.fullName}.
                  </div>
                ) : (
                  snapshot.currentPlayerBids.map((b, i) => (
                    <div
                      key={b.id}
                      className={`neo-card-sm flex items-center justify-between px-3 py-1.5 text-xs ${
                        i === 0 ? 'border-[#FFE600]' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <FranchiseBadge code={b.franchiseCode} size="xs" />
                        <span className="font-bold">{b.bidderName}</span>
                        {b.isAutoBid && (
                          <span className="border border-black bg-[#FF6B00] px-1 text-[9px] font-bold text-black">
                            AUTO
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num font-extrabold text-[#FFE600]">
                        {formatCrores(b.amountLakhs)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: ALL PARTICIPATING TEAMS */}
          <div className="neo-card p-4 lg:col-span-4">
            <div className="mb-3 flex items-center justify-between border-b-2 border-black pb-2">
              <span className="font-display text-sm font-bold uppercase">
                PARTICIPATING FRANCHISES ({activeParticipants.length})
              </span>
            </div>

            <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
              {activeParticipants.map((p) => {
                const code = p.franchiseCode!;
                const ledger = snapshot.ledgers[code];
                const isLeading = snapshot.highestBidderParticipantId === p.id;
                const hasPassed = snapshot.passedParticipantIds.includes(p.id);
                const teamEligibility = evaluateBidEligibility({ snapshot, participant: p });

                return (
                  <div
                    key={p.id}
                    className={`neo-card-sm p-3 ${
                      isLeading ? 'ring-3 ring-[#00F5A0]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FranchiseBadge code={code} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate font-display text-xs font-bold">
                            {p.displayName} {p.id === me.id ? '(YOU)' : ''}
                          </div>
                          <div className="font-mono-num text-[11px] font-extrabold text-[#00F5A0]">
                            Purse: {formatCrores(ledger.remainingPurseLakhs)}
                          </div>
                        </div>
                      </div>

                      {isLeading ? (
                        <span className="neo-badge bg-[#00F5A0] px-2 py-0.5 text-[10px] text-black">
                          LEADING
                        </span>
                      ) : hasPassed ? (
                        <span className="neo-badge bg-[#44443d] px-2 py-0.5 text-[10px] text-white">
                          PASSED
                        </span>
                      ) : !teamEligibility.canBid ? (
                        <span
                          className="neo-badge bg-[#FF2E4C] px-2 py-0.5 text-[10px] text-white"
                          title={teamEligibility.reason ?? ''}
                        >
                          LOCKED
                        </span>
                      ) : (
                        <span className="neo-badge bg-[#FFE600] px-2 py-0.5 text-[10px] text-black">
                          ACTIVE
                        </span>
                      )}
                    </div>

                    <div className="mt-2 grid grid-cols-3 gap-1 border-t border-black/30 pt-2 font-mono-num text-[10px]">
                      <div>
                        <span className="text-[var(--text-muted)]">Squad: </span>
                        <strong>
                          {ledger.totalSquadCount}/{snapshot.settings.maxSquadSize}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">Left: </span>
                        <strong>{ledger.squadSlotsRemaining}</strong>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">OS Left: </span>
                        <strong>{ledger.overseasSlotsRemaining}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM PANEL: BID CONTROLS + AUTO-BID + EVENT LOG */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="neo-card p-4 lg:col-span-7">
          {me.isSpectator ? (
            <div className="flex items-center justify-between gap-3 bg-[var(--bg-elevated)] p-4 border-2 border-black">
              <div>
                <div className="font-display text-base font-bold text-[#FFE600]">
                  SPECTATOR MODE ACTIVE
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  You are watching the live broadcast. Bidding controls are disabled for spectators.
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {me.franchiseCode && <FranchiseBadge code={me.franchiseCode} size="sm" />}
                  {myLedger && (
                    <div className="font-mono-num text-xs">
                      <span className="text-[var(--text-muted)]">Purse: </span>
                      <strong className="text-[#00F5A0]">
                        {formatCrores(myLedger.remainingPurseLakhs)}
                      </strong>
                      <span className="mx-2 text-[var(--text-muted)]">•</span>
                      <span className="text-[var(--text-muted)]">Max Safe Bid: </span>
                      <strong className="text-[#FFE600]">
                        {formatCrores(myLedger.maxSafeBidLakhs)}
                      </strong>
                    </div>
                  )}
                </div>
                {!eligibility.canBid && eligibility.reason && (
                  <span className="inline-flex items-center gap-1 border-2 border-black bg-[#FF2E4C] px-2.5 py-1 text-[11px] font-bold text-white">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {eligibility.reason}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={!eligibility.canBid || snapshot.phase !== 'bidding'}
                  onClick={() => sendWs({ type: 'PLACE_BID' })}
                  className="neo-btn flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 bg-[#FFE600] px-6 py-4 text-base text-black"
                >
                  <Gavel className="h-5 w-5" />
                  {eligibility.nextBidLakhs !== null
                    ? `BID ${formatCrores(eligibility.nextBidLakhs)}`
                    : 'PLACE BID'}
                </button>

                {quickJump2 && quickJump2 <= eligibility.maxSafeBidLakhs && (
                  <button
                    type="button"
                    disabled={!eligibility.canBid || snapshot.phase !== 'bidding'}
                    onClick={() => sendWs({ type: 'PLACE_BID', amountLakhs: quickJump2 })}
                    className="neo-btn inline-flex items-center gap-1 bg-[#FF6B00] px-4 py-4 text-xs text-black"
                  >
                    <Flame className="h-4 w-4" />
                    {formatCrores(quickJump2)}
                  </button>
                )}

                {quickJump5 && quickJump5 <= eligibility.maxSafeBidLakhs && (
                  <button
                    type="button"
                    disabled={!eligibility.canBid || snapshot.phase !== 'bidding'}
                    onClick={() => sendWs({ type: 'PLACE_BID', amountLakhs: quickJump5 })}
                    className="neo-btn inline-flex items-center gap-1 bg-[#FF2E4C] px-4 py-4 text-xs text-white"
                  >
                    <Zap className="h-4 w-4" />
                    {formatCrores(quickJump5)}
                  </button>
                )}

                <button
                  type="button"
                  disabled={
                    snapshot.phase !== 'bidding' ||
                    snapshot.highestBidderParticipantId === me.id ||
                    iPassed
                  }
                  onClick={() => sendWs({ type: 'PASS_PLAYER' })}
                  className="neo-btn inline-flex items-center gap-1.5 bg-[var(--bg-elevated)] px-5 py-4 text-xs text-[var(--text-primary)]"
                >
                  <Ban className="h-4 w-4" />
                  {iPassed ? 'PASSED' : 'PASS'}
                </button>
              </div>

              {snapshot.settings.autoBidEnabled && snapshot.phase === 'bidding' && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-black pt-3 text-xs">
                  <div className="font-bold">
                    Auto-Bid Max (₹ Cr):{' '}
                    {myAutoMax ? (
                      <span className="font-mono-num text-[#00F5A0]">
                        Active up to {formatCrores(myAutoMax)}
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">Not set</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.25"
                      min="0.5"
                      placeholder="e.g. 8.50"
                      value={autoBidInputCr}
                      onChange={(e) => setAutoBidInputCr(e.target.value)}
                      className="neo-input w-24 py-1 font-mono-num text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const lakhs = croresToLakhs(Number(autoBidInputCr) || 0);
                        sendWs({ type: 'SET_AUTO_BID', maxLakhs: lakhs });
                      }}
                      className="neo-btn bg-[#00F5A0] px-3 py-1.5 text-[11px] text-black"
                    >
                      SET AUTO-MAX
                    </button>
                    {myAutoMax && (
                      <button
                        type="button"
                        onClick={() => {
                          setAutoBidInputCr('');
                          sendWs({ type: 'SET_AUTO_BID', maxLakhs: null });
                        }}
                        className="neo-btn bg-[#FF2E4C] px-2.5 py-1.5 text-[11px] text-white"
                      >
                        CLEAR
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* AUCTION EVENT LOG */}
        <div className="neo-card p-4 lg:col-span-5">
          <div className="mb-2 border-b-2 border-black pb-1.5 font-display text-xs font-bold uppercase text-[var(--text-muted)]">
            AUCTION EVENT LOG
          </div>
          <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {recentLogs.length === 0 ? (
              <div className="text-[var(--text-muted)]">Waiting for auction events...</div>
            ) : (
              recentLogs.map((tx) => (
                <div key={tx.id} className="flex items-start justify-between gap-2 border-b border-black/20 pb-1">
                  <span className="font-medium">{tx.description}</span>
                  {tx.amountLakhs > 0 && tx.type !== 'slot_skipped' && (
                    <span className="shrink-0 font-mono-num font-bold text-[#FFE600]">
                      {formatCrores(tx.amountLakhs)}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* CONFIRMATION MODALS */}
      <ConfirmModal
        open={confirmSkipOpen}
        title={`Skip Lot ${currentSlot?.setNo ?? ''}?`}
        description={`All remaining pending players in ${currentSlot?.categoryName ?? 'this lot'} will move to the Skipped Pool (you can reopen them at the end of the auction), and the auction will advance to the next lot.`}
        confirmLabel="Skip Lot Now"
        tone="warning"
        onConfirm={() => {
          setConfirmSkipOpen(false);
          sendWs({ type: 'SKIP_SLOT' });
        }}
        onCancel={() => setConfirmSkipOpen(false)}
      />

      <ConfirmModal
        open={confirmEndOpen}
        title="End Auction Early?"
        description="Ending the auction locks all current squads and immediately moves the room to the Final Results & Squad Comparison screen."
        confirmLabel="End Auction"
        tone="danger"
        onConfirm={() => {
          setConfirmEndOpen(false);
          sendWs({ type: 'END_AUCTION' });
        }}
        onCancel={() => setConfirmEndOpen(false)}
      />
    </div>
  );
};
