import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  ChevronDown,
  ChevronUp,
  FastForward,
  Flame,
  Gavel,
  PanelRightClose,
  PanelRightOpen,
  ShieldAlert,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import { formatCrores, croresToLakhs, getBidIncrementLakhs } from '@shared/money';
import { evaluateBidEligibility } from '@shared/rules';
import type { FranchiseCode, RoomParticipant, RoomStateSnapshot } from '@shared/types';
import { ConfirmModal } from '@/components/ConfirmModal';
import { FranchiseBadge } from '@/components/FranchiseBadge';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { LiveAuctionHeader } from '@/components/room/LiveAuctionHeader';
import {
  ParticipantTeamCard,
  SquadDropdownList,
} from '@/components/room/ParticipantTeamCard';
import { RoomChat } from '@/components/room/RoomChat';
import { useArenaStore } from '@/store/useArenaStore';
import { soundEngine } from '@/utils/soundEngine';

interface AuctionStageProps {
  snapshot: RoomStateSnapshot;
  me: RoomParticipant;
  unreadChatCount: number;
  mobileChatOpen: boolean;
  onToggleMobileChat: () => void;
  onChatOpened: () => void;
}

export const AuctionStage: React.FC<AuctionStageProps> = ({
  snapshot,
  me,
  unreadChatCount,
  mobileChatOpen,
  onToggleMobileChat,
  onChatOpened,
}) => {
  const sendWs = useArenaStore((s) => s.sendWs);
  const clockOffsetMs = useArenaStore((s) => s.clockOffsetMs);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmSkipOpen, setConfirmSkipOpen] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [autoBidInputCr, setAutoBidInputCr] = useState('');
  const [showMobileAutoBid, setShowMobileAutoBid] = useState(false);

  // Expandable UI states (keep primary stage ultra-clean)
  const [expandedDesktopTeam, setExpandedDesktopTeam] = useState<FranchiseCode | null>(null);
  const [expandedMobileTeam, setExpandedMobileTeam] = useState<FranchiseCode | null>(null);
  const [showPlayerDetails, setShowPlayerDetails] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [rightTab, setRightTab] = useState<'activity' | 'chat'>('activity');

  const lastTickSecRef = useRef<number | null>(null);

  // Reset player details dropdown on player change
  useEffect(() => {
    setShowPlayerDetails(false);
  }, [snapshot.currentPlayerId]);

  useEffect(() => {
    if (rightTab === 'chat' && !rightCollapsed) {
      onChatOpened();
    }
  }, [rightTab, rightCollapsed, snapshot.messages.length, onChatOpened]);

  // Immediately snap local clock whenever server deadline/state changes
  useEffect(() => {
    setNowMs(Date.now());
  }, [snapshot.timerEndsAt, snapshot.serverTime, snapshot.phase]);

  // Smooth 100ms UI countdown synchronized with server clock offset
  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 100);
    return () => clearInterval(iv);
  }, []);

  const totalSec = Math.max(5, snapshot.settings.timerDurationSec);
  const maxDurationMs = totalSec * 1000;
  const serverNow = nowMs + clockOffsetMs;
  const rawRemainingMs =
    snapshot.phase === 'paused'
      ? snapshot.pausedRemainingMs ?? 0
      : snapshot.phase === 'bidding' && snapshot.timerEndsAt
        ? snapshot.timerEndsAt - serverNow
        : 0;
  const remainingMs = Math.max(0, Math.min(maxDurationMs, rawRemainingMs));
  const remainingSec = Math.ceil(remainingMs / 1000);
  const timerPct =
    snapshot.phase === 'bidding' || snapshot.phase === 'paused'
      ? Math.max(0, Math.min(100, (remainingMs / maxDurationMs) * 100))
      : 0;

  // Countdown audio cues once per second
  useEffect(() => {
    if (
      snapshot.phase !== 'bidding' ||
      !snapshot.timerEndsAt ||
      remainingSec <= 0 ||
      remainingSec > 10
    ) {
      lastTickSecRef.current = null;
      return;
    }
    if (lastTickSecRef.current !== remainingSec) {
      lastTickSecRef.current = remainingSec;
      if (remainingSec <= 5) soundEngine.playFinalWarning();
      else soundEngine.playTick();
    }
  }, [remainingSec, snapshot.phase, snapshot.timerEndsAt]);

  const currentSlot = useMemo(
    () => snapshot.slots.find((s) => s.setNo === snapshot.currentSlotNo) ?? null,
    [snapshot.slots, snapshot.currentSlotNo]
  );

  const slotRemainingCount = useMemo(() => {
    if (snapshot.currentSlotNo === null) {
      return snapshot.pool.filter(
        (p) => p.isAccelerated && (p.status === 'pending' || p.status === 'active')
      ).length;
    }
    return snapshot.pool.filter(
      (p) =>
        p.setNo === snapshot.currentSlotNo &&
        !p.isAccelerated &&
        (p.status === 'pending' || p.status === 'active')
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

  const previousBid =
    snapshot.currentPlayerBids.length > 1 ? snapshot.currentPlayerBids[1] : null;

  const recentlySold = useMemo(
    () =>
      snapshot.transactions
        .filter((t) => t.type === 'auction_sale' || t.type === 'accelerated_sale')
        .slice(-6)
        .reverse(),
    [snapshot.transactions]
  );

  const recentActivity = useMemo(
    () => snapshot.transactions.slice(-10).reverse(),
    [snapshot.transactions]
  );

  const highestBidderName =
    snapshot.participants.find((p) => p.id === snapshot.highestBidderParticipantId)?.displayName ??
    null;

  const timerColorText =
    remainingSec <= 5
      ? 'text-[#FF2E4C] animate-pulse'
      : remainingSec <= 10
        ? 'text-[#FF6B00]'
        : 'text-[#00F5A0]';
  const timerColorBar =
    remainingSec <= 5 ? 'bg-[#FF2E4C]' : remainingSec <= 10 ? 'bg-[#FF6B00]' : 'bg-[#00F5A0]';

  const handleDesktopChatToggle = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onToggleMobileChat();
      return;
    }
    if (rightCollapsed) {
      setRightCollapsed(false);
      setRightTab('chat');
    } else if (rightTab === 'chat') {
      setRightTab('activity');
    } else {
      setRightTab('chat');
    }
  };

  const expandedMobileParticipant = expandedMobileTeam
    ? activeParticipants.find((p) => p.franchiseCode === expandedMobileTeam) ?? null
    : null;

  return (
    <div className="flex flex-col bg-arena-grid lg:h-[100dvh] lg:overflow-hidden">
      {/* COMPACT LIVE AUCTION HEADER */}
      <LiveAuctionHeader
        snapshot={snapshot}
        me={me}
        unreadChatCount={
          mobileChatOpen || (!rightCollapsed && rightTab === 'chat') ? 0 : unreadChatCount
        }
        onToggleChat={handleDesktopChatToggle}
        onPause={() => sendWs({ type: 'PAUSE_AUCTION' })}
        onResume={() => sendWs({ type: 'RESUME_AUCTION' })}
        onRequestSkip={() => setConfirmSkipOpen(true)}
        onRequestEnd={() => setConfirmEndOpen(true)}
      />

      {/* SLOT INTRO FULL STAGE OVERLAY (when between sets) */}
      {snapshot.phase === 'slot_intro' && currentSlot && (
        <div className="flex flex-1 items-center justify-center p-4">
          <motion.div
            key={`slot-intro-${currentSlot.setNo}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="neo-card w-full max-w-2xl border-[4px] border-[#FFE600] bg-[#101010] p-6 text-center text-white sm:p-8"
          >
            <div className="inline-block border-[3px] border-black bg-[#FFE600] px-4 py-1 font-mono-num text-xs font-extrabold text-black shadow-[4px_4px_0px_#000] sm:text-sm">
              LOT {currentSlot.setNo} OF {snapshot.slots.length} • {currentSlot.setCode}
            </div>
            <h2 className="mt-4 font-poster text-3xl uppercase tracking-wide text-[#FFE600] sm:text-5xl">
              {currentSlot.categoryName}
            </h2>
            <div className="mt-5 flex justify-center gap-4">
              <div className="neo-card-sm bg-[#1B1B1B] px-5 py-2.5">
                <div className="text-[11px] font-bold uppercase text-[#B3B3A8]">Players</div>
                <div className="font-mono-num text-2xl font-extrabold text-white">
                  {currentSlot.playerCount}
                </div>
              </div>
              <div className="neo-card-sm bg-[#1B1B1B] px-5 py-2.5">
                <div className="text-[11px] font-bold uppercase text-[#B3B3A8]">Remaining</div>
                <div className="font-mono-num text-2xl font-extrabold text-[#00F5A0]">
                  {slotRemainingCount}
                </div>
              </div>
            </div>
            {me.isHost && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'ENTER_SLOT_NOW' })}
                className="neo-btn mt-5 inline-flex items-center gap-2 bg-[#00F5A0] px-6 py-3 text-sm text-black"
              >
                <FastForward className="h-4 w-4" />
                START LOT NOW
              </button>
            )}
          </motion.div>
        </div>
      )}

      {/* =====================================================================
          DESKTOP / LAPTOP 3-COLUMN SINGLE-SCREEN COCKPIT (lg+ -> 100dvh)
          Fits cleanly inside 1280x720, 1366x768, and 1920x1080 without scrolling
         ===================================================================== */}
      {currentPlayer && snapshot.phase !== 'slot_intro' && (
        <div className="hidden lg:grid lg:flex-1 lg:min-h-0 lg:grid-cols-12 lg:gap-3 lg:px-3 lg:py-2.5">
          {/* LEFT COLUMN: PARTICIPANTS & EXPANDABLE SQUADS */}
          <aside className="neo-card flex min-h-0 flex-col p-2.5 lg:col-span-4 xl:col-span-3">
            <div className="mb-2 flex shrink-0 items-center justify-between border-b-2 border-black pb-1.5">
              <span className="font-display text-xs font-bold uppercase">
                PARTICIPANTS ({activeParticipants.length})
              </span>
              <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                Click team to view squad
              </span>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
              {activeParticipants.map((p) => {
                const code = p.franchiseCode!;
                const ledger = snapshot.ledgers[code];
                const teamEligibility = evaluateBidEligibility({ snapshot, participant: p });
                return (
                  <ParticipantTeamCard
                    key={p.id}
                    participant={p}
                    isMe={p.id === me.id}
                    ledger={ledger}
                    maxSquadSize={snapshot.settings.maxSquadSize}
                    maxOverseas={snapshot.settings.maxOverseas}
                    isLeading={snapshot.highestBidderParticipantId === p.id}
                    hasPassed={snapshot.passedParticipantIds.includes(p.id)}
                    canBid={teamEligibility.canBid}
                    lockReason={teamEligibility.reason}
                    expanded={expandedDesktopTeam === code}
                    onToggleExpand={() =>
                      setExpandedDesktopTeam((prev) => (prev === code ? null : code))
                    }
                  />
                );
              })}
            </div>
          </aside>

          {/* CENTER COLUMN: HERO PLAYER + CURRENT BID + TIMER + BID/PASS */}
          <section
            className={`neo-card relative flex min-h-0 flex-col justify-between overflow-hidden p-3 xl:p-4 ${
              rightCollapsed ? 'lg:col-span-7 xl:col-span-8' : 'lg:col-span-5 xl:col-span-6'
            }`}
          >
            {/* SOLD / UNSOLD ANIMATED OVERLAY */}
            <AnimatePresence>
              {(snapshot.phase === 'sold_reveal' || snapshot.phase === 'unsold_reveal') && (
                <motion.div
                  initial={{ scale: 0.88, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className={`absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center ${
                    snapshot.phase === 'sold_reveal'
                      ? 'bg-[#00F5A0] text-black'
                      : 'bg-[#FF2E4C] text-white'
                  }`}
                >
                  <Gavel className="mb-2 h-14 w-14 animate-bounce" />
                  <div className="font-poster text-6xl uppercase tracking-wider">
                    {snapshot.phase === 'sold_reveal' ? 'SOLD!' : 'UNSOLD'}
                  </div>
                  <div className="mt-1 font-display text-2xl font-bold">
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
                        <div className="border-[3px] border-black bg-[#FFE600] px-5 py-1.5 font-mono-num text-3xl font-extrabold text-black shadow-[4px_4px_0px_#000]">
                          {formatCrores(snapshot.currentBidLakhs)}
                        </div>
                      </div>
                    )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Top Slot Banner + Player Core Info */}
            <div className="min-h-0 space-y-2.5 overflow-y-auto pr-0.5">
              {/* Slot Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-black pb-1.5">
                <div className="flex items-center gap-2">
                  {currentSlot ? (
                    <>
                      <span className="border-2 border-black bg-[#FFE600] px-2 py-0.5 font-mono-num text-[11px] font-extrabold text-black">
                        LOT {currentSlot.setNo}/{snapshot.slots.length} ({currentSlot.setCode})
                      </span>
                      <span className="font-display text-xs font-bold uppercase xl:text-sm">
                        {currentSlot.categoryName}
                      </span>
                    </>
                  ) : (
                    <span className="border-2 border-black bg-[#FF6B00] px-2 py-0.5 font-display text-xs font-bold text-black">
                      ⚡ ACCELERATED ROUND
                    </span>
                  )}
                </div>
                <span className="font-mono-num text-[11px] font-bold text-[var(--text-muted)]">
                  {slotRemainingCount} left in slot
                </span>
              </div>

              {/* Hero Player Row (Name, Photo, Role, Nationality, Base Price + Player Details Dropdown) */}
              <div className="flex items-center gap-3.5">
                <PlayerAvatar
                  fullName={currentPlayer.fullName}
                  country={currentPlayer.country}
                  isOverseas={currentPlayer.isOverseas}
                  role={currentPlayer.specialism}
                  teamHint={currentPlayer.ipl2026Team}
                  imageUrl={currentPlayer.imageUrl}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="border border-black bg-[#FFE600] px-1.5 py-0.5 font-display text-[10px] font-extrabold text-black">
                      {currentPlayer.specialism}
                    </span>
                    <span
                      className={`border border-black px-1.5 py-0.5 font-display text-[10px] font-extrabold ${
                        currentPlayer.isOverseas
                          ? 'bg-[#FF2E4C] text-white'
                          : 'bg-[#0057E2] text-white'
                      }`}
                    >
                      {currentPlayer.isOverseas
                        ? `OVERSEAS (${currentPlayer.country})`
                        : 'INDIA'}
                    </span>
                    <span className="border border-black bg-[var(--bg-elevated)] px-1.5 py-0.5 font-display text-[10px] font-bold">
                      {currentPlayer.cuaStatus}
                    </span>
                  </div>

                  <h1 className="mt-1 truncate font-poster text-3xl uppercase leading-none xl:text-4xl">
                    {currentPlayer.fullName}
                  </h1>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono-num text-xs font-bold">
                      Base Price:{' '}
                      <span className="text-sm font-extrabold text-[#FFE600]">
                        {formatCrores(currentPlayer.basePriceLakhs)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowPlayerDetails((v) => !v)}
                      className="inline-flex items-center gap-1 border border-black bg-[var(--bg-elevated)] px-2 py-0.5 font-display text-[10px] font-bold uppercase hover:bg-[#FFE600] hover:text-black cursor-pointer"
                    >
                      Player Details
                      {showPlayerDetails ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Collapsible Secondary Player Stats Dropdown */}
              <AnimatePresence initial={false}>
                {showPlayerDetails && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-4 gap-1.5 border-2 border-black bg-[var(--bg-elevated)] p-2 text-[11px]">
                      <div>
                        <span className="text-[var(--text-muted)]">Age: </span>
                        <strong>{currentPlayer.age ?? '—'}</strong>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">Bat: </span>
                        <strong>{currentPlayer.battingStyle ?? '—'}</strong>
                      </div>
                      <div className="col-span-2 truncate">
                        <span className="text-[var(--text-muted)]">Bowl: </span>
                        <strong>{currentPlayer.bowlingStyle ?? '—'}</strong>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">Test: </span>
                        <strong className="font-mono-num">{currentPlayer.testCaps ?? '—'}</strong>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">ODI: </span>
                        <strong className="font-mono-num">{currentPlayer.odiCaps ?? '—'}</strong>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">T20I: </span>
                        <strong className="font-mono-num">{currentPlayer.t20Caps ?? '—'}</strong>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">IPL: </span>
                        <strong className="font-mono-num">
                          {currentPlayer.iplCaps ?? '—'}
                          {currentPlayer.ipl2026Team ? ` (${currentPlayer.ipl2026Team})` : ''}
                        </strong>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* CURRENT BID + HIGHEST BIDDER */}
              <motion.div
                key={`${currentPlayer.id}-${snapshot.currentBidLakhs ?? 'base'}`}
                initial={{ scale: 0.985 }}
                animate={{ scale: 1 }}
                className="border-[3px] border-black bg-[#101010] px-4 py-3 text-center text-white shadow-[4px_4px_0px_#000]"
              >
                <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#FFE600]">
                  {snapshot.currentBidLakhs !== null ? 'CURRENT BID' : 'OPENING BASE PRICE'}
                </div>
                <div className="mt-0.5 font-mono-num text-4xl font-extrabold tracking-tight text-white xl:text-5xl">
                  {formatCrores(snapshot.currentBidLakhs ?? currentPlayer.basePriceLakhs)}
                </div>
                <div className="mt-2 flex items-center justify-center gap-2">
                  {snapshot.highestBidderFranchise ? (
                    <div className="inline-flex items-center gap-2 border-2 border-black bg-[#FFE600] px-3 py-0.5 text-black">
                      <span className="font-display text-[11px] font-bold uppercase">
                        Highest Bidder:
                      </span>
                      <FranchiseBadge code={snapshot.highestBidderFranchise} size="xs" />
                      <span className="font-display text-xs font-bold">{highestBidderName}</span>
                    </div>
                  ) : (
                    <span className="text-xs font-bold uppercase text-[#B3B3A8]">
                      Highest Bidder: None yet
                    </span>
                  )}
                </div>
              </motion.div>

              {/* COUNTDOWN TIMER DIRECTLY ABOVE BID BUTTON */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-display text-xs font-bold uppercase text-[var(--text-muted)]">
                    <Timer className="h-3.5 w-3.5" />
                    COUNTDOWN
                  </span>
                  <span className={`font-mono-num text-xl font-extrabold xl:text-2xl ${timerColorText}`}>
                    {snapshot.phase === 'paused'
                      ? `PAUSED (${remainingSec}s)`
                      : `${remainingSec} SECONDS REMAINING`}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden border-2 border-black bg-[var(--bg-elevated)]">
                  <div
                    className={`h-full transition-all duration-100 ${timerColorBar}`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* BIDDING CONTROLS DIRECTLY BENEATH TIMER */}
            <div className="mt-2.5 shrink-0 border-t-[3px] border-black pt-2.5">
              {me.isSpectator ? (
                <div className="border-2 border-black bg-[var(--bg-elevated)] p-2.5 text-center font-display text-xs font-bold text-[#FFE600]">
                  SPECTATOR MODE — BIDDING CONTROLS DISABLED
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      {me.franchiseCode && <FranchiseBadge code={me.franchiseCode} size="xs" />}
                      {myLedger && (
                        <span className="font-mono-num">
                          Purse:{' '}
                          <strong className="text-[#00F5A0]">
                            {formatCrores(myLedger.remainingPurseLakhs)}
                          </strong>
                          {' • '}Max Safe:{' '}
                          <strong className="text-[#FFE600]">
                            {formatCrores(myLedger.maxSafeBidLakhs)}
                          </strong>
                        </span>
                      )}
                    </div>
                    {!eligibility.canBid && eligibility.reason && (
                      <span className="inline-flex items-center gap-1 border border-black bg-[#FF2E4C] px-2 py-0.5 text-[10px] font-bold text-white">
                        <ShieldAlert className="h-3 w-3 shrink-0" />
                        {eligibility.reason}
                      </span>
                    )}
                  </div>

                  <div className="flex items-stretch gap-2">
                    <button
                      type="button"
                      disabled={!eligibility.canBid || snapshot.phase !== 'bidding'}
                      onClick={() => sendWs({ type: 'PLACE_BID' })}
                      className="neo-btn flex-1 inline-flex items-center justify-center gap-2 bg-[#FFE600] px-4 py-3 text-sm text-black xl:text-base"
                    >
                      <Gavel className="h-4 w-4 shrink-0 xl:h-5 xl:w-5" />
                      <span className="whitespace-nowrap">
                        {eligibility.nextBidLakhs !== null
                          ? `BID ${formatCrores(eligibility.nextBidLakhs)}`
                          : 'PLACE BID'}
                      </span>
                    </button>

                    {quickJump2 && quickJump2 <= eligibility.maxSafeBidLakhs && (
                      <button
                        type="button"
                        disabled={!eligibility.canBid || snapshot.phase !== 'bidding'}
                        onClick={() => sendWs({ type: 'PLACE_BID', amountLakhs: quickJump2 })}
                        className="neo-btn shrink-0 inline-flex items-center gap-1 bg-[#FF6B00] px-3 py-3 text-xs text-black"
                        title="Quick jump +2 increments"
                      >
                        <Flame className="h-3.5 w-3.5 shrink-0" />
                        {formatCrores(quickJump2)}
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
                      className="neo-btn shrink-0 inline-flex items-center gap-1.5 bg-[var(--bg-elevated)] px-4 py-3 text-xs text-[var(--text-primary)]"
                    >
                      <Ban className="h-4 w-4 shrink-0" />
                      {iPassed ? 'PASSED' : 'PASS'}
                    </button>
                  </div>

                  {snapshot.settings.autoBidEnabled && snapshot.phase === 'bidding' && (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[var(--text-muted)]">
                        Auto-Bid Max:{' '}
                        {myAutoMax ? (
                          <strong className="font-mono-num text-[#00F5A0]">
                            {formatCrores(myAutoMax)}
                          </strong>
                        ) : (
                          'Off'
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.25"
                          min="0.5"
                          placeholder="₹ Cr max"
                          value={autoBidInputCr}
                          onChange={(e) => setAutoBidInputCr(e.target.value)}
                          className="neo-input w-24 py-0.5 font-mono-num text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const lakhs = croresToLakhs(Number(autoBidInputCr) || 0);
                            sendWs({ type: 'SET_AUTO_BID', maxLakhs: lakhs });
                          }}
                          className="neo-btn bg-[#00F5A0] px-2.5 py-1 text-[10px] text-black"
                        >
                          SET
                        </button>
                        {myAutoMax && (
                          <button
                            type="button"
                            onClick={() => {
                              setAutoBidInputCr('');
                              sendWs({ type: 'SET_AUTO_BID', maxLakhs: null });
                            }}
                            className="neo-btn bg-[#FF2E4C] px-2 py-1 text-[10px] text-white"
                          >
                            CLR
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* RIGHT COLUMN: LIVE AUCTION INFORMATION (COLLAPSIBLE) */}
          {rightCollapsed ? (
            <aside className="neo-card flex flex-col items-center py-3 lg:col-span-1">
              <button
                type="button"
                onClick={() => setRightCollapsed(false)}
                className="neo-btn bg-[#FFE600] p-1.5 text-black"
                title="Expand Live Activity"
                aria-label="Expand Live Activity"
              >
                <PanelRightOpen className="h-4 w-4" />
              </button>
              <span
                className="mt-4 font-display text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]"
                style={{ writingMode: 'vertical-rl' }}
              >
                LIVE ACTIVITY ({snapshot.currentPlayerBids.length})
              </span>
            </aside>
          ) : (
            <aside className="neo-card flex min-h-0 flex-col p-2.5 lg:col-span-3">
              <div className="mb-2 flex shrink-0 items-center justify-between gap-1 border-b-2 border-black pb-1.5">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setRightTab('activity')}
                    className={`neo-badge px-2 py-0.5 text-[10px] cursor-pointer ${
                      rightTab === 'activity'
                        ? 'bg-[#FFE600] text-black'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    }`}
                  >
                    Activity
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('chat')}
                    className={`neo-badge relative inline-flex items-center gap-1 px-2 py-0.5 text-[10px] cursor-pointer ${
                      rightTab === 'chat'
                        ? 'bg-[#FFE600] text-black'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    }`}
                  >
                    Chat
                    {unreadChatCount > 0 && rightTab !== 'chat' && (
                      <span className="bg-[#FF2E4C] px-1 text-[9px] text-white">
                        {unreadChatCount}
                      </span>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setRightCollapsed(true)}
                  className="border border-black bg-[var(--bg-elevated)] p-1 hover:bg-[#FFE600] hover:text-black cursor-pointer"
                  title="Collapse panel"
                  aria-label="Collapse Live Activity panel"
                >
                  <PanelRightClose className="h-3.5 w-3.5" />
                </button>
              </div>

              {rightTab === 'chat' ? (
                <div className="min-h-0 flex-1">
                  <RoomChat snapshot={snapshot} className="h-full border-0 shadow-none" />
                </div>
              ) : (
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 text-xs">
                  {/* Current & Previous Bidder Snapshot */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="neo-card-sm p-2">
                      <div className="text-[9px] font-bold uppercase text-[var(--text-muted)]">
                        Highest Bidder
                      </div>
                      <div className="mt-1">
                        {snapshot.highestBidderFranchise ? (
                          <FranchiseBadge code={snapshot.highestBidderFranchise} size="xs" />
                        ) : (
                          <span className="text-[11px] font-bold text-[var(--text-muted)]">—</span>
                        )}
                      </div>
                    </div>
                    <div className="neo-card-sm p-2">
                      <div className="text-[9px] font-bold uppercase text-[var(--text-muted)]">
                        Previous Bidder
                      </div>
                      <div className="mt-1">
                        {previousBid ? (
                          <FranchiseBadge code={previousBid.franchiseCode} size="xs" />
                        ) : (
                          <span className="text-[11px] font-bold text-[var(--text-muted)]">—</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Latest Bids */}
                  <div>
                    <div className="mb-1 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                      Latest Bids ({snapshot.currentPlayerBids.length})
                    </div>
                    <div className="space-y-1">
                      {snapshot.currentPlayerBids.length === 0 ? (
                        <div className="border border-dashed border-[#44443d] p-2 text-center text-[11px] text-[var(--text-muted)]">
                          No bids on current player yet.
                        </div>
                      ) : (
                        snapshot.currentPlayerBids.slice(0, 6).map((b, i) => (
                          <div
                            key={b.id}
                            className={`flex items-center justify-between border border-black bg-[var(--bg-elevated)] px-2 py-1 text-[11px] ${
                              i === 0 ? 'border-[#FFE600]' : ''
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <FranchiseBadge code={b.franchiseCode} size="xs" />
                              <span className="truncate font-semibold">{b.bidderName}</span>
                              {b.isAutoBid && (
                                <span className="bg-[#FF6B00] px-1 text-[8px] font-bold text-black">
                                  AUTO
                                </span>
                              )}
                            </div>
                            <span className="ml-2 shrink-0 font-mono-num font-extrabold text-[#FFE600]">
                              {formatCrores(b.amountLakhs)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Recently Sold Players */}
                  <div>
                    <div className="mb-1 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                      Recently Sold ({recentlySold.length})
                    </div>
                    <div className="space-y-1">
                      {recentlySold.length === 0 ? (
                        <div className="text-[11px] text-[var(--text-muted)]">
                          No completed sales yet.
                        </div>
                      ) : (
                        recentlySold.map((tx) => (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between border border-black/40 bg-[var(--bg-elevated)] px-2 py-1 text-[11px]"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {tx.franchiseCode && (
                                <FranchiseBadge code={tx.franchiseCode} size="xs" />
                              )}
                              <span className="truncate font-bold">{tx.playerName}</span>
                            </div>
                            <span className="ml-2 shrink-0 font-mono-num font-bold text-[#00F5A0]">
                              {formatCrores(tx.amountLakhs)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Recent Auction Activity */}
                  <div>
                    <div className="mb-1 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                      Recent Activity
                    </div>
                    <div className="space-y-1">
                      {recentActivity.map((tx) => (
                        <div
                          key={tx.id}
                          className="border-b border-black/25 pb-1 text-[10px] text-[var(--text-muted)]"
                        >
                          {tx.description}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {/* SLIM DESKTOP BOTTOM CREDIT BAR (fits within 100dvh!) */}
      <div className="hidden lg:flex shrink-0 items-center justify-between border-t-2 border-black bg-[var(--bg-secondary)] px-4 py-1 text-[10px] font-bold">
        <span className="uppercase tracking-wider text-[var(--text-muted)]">
          IPL AUCTION ARENA • AUTHORITATIVE SERVER SYNC
        </span>
        <span>
          Made with ❤️ by{' '}
          <span className="border border-black bg-[#FFE600] px-1.5 py-0.5 text-black">Irfan</span>
        </span>
      </div>

      {/* =====================================================================
          MOBILE LAYOUT (< lg): Dedicated ergonomic vertical flow + Sticky Bottom Bid Bar
         ===================================================================== */}
      {currentPlayer && snapshot.phase !== 'slot_intro' && (
        <div className="flex flex-col gap-2.5 px-2.5 pt-2 pb-28 lg:hidden">
          {/* 2-3. Current Player Name, Category, Image, Essential Info & Details Dropdown */}
          <div className="neo-card relative overflow-hidden p-3">
            {/* SOLD / UNSOLD OVERLAY ON MOBILE */}
            <AnimatePresence>
              {(snapshot.phase === 'sold_reveal' || snapshot.phase === 'unsold_reveal') && (
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className={`absolute inset-0 z-20 flex flex-col items-center justify-center p-4 text-center ${
                    snapshot.phase === 'sold_reveal'
                      ? 'bg-[#00F5A0] text-black'
                      : 'bg-[#FF2E4C] text-white'
                  }`}
                >
                  <Gavel className="mb-1.5 h-10 w-10 animate-bounce" />
                  <div className="font-poster text-4xl uppercase">
                    {snapshot.phase === 'sold_reveal' ? 'SOLD!' : 'UNSOLD'}
                  </div>
                  <div className="font-display text-lg font-bold">{currentPlayer.fullName}</div>
                  {snapshot.phase === 'sold_reveal' &&
                    snapshot.highestBidderFranchise &&
                    snapshot.currentBidLakhs !== null && (
                      <div className="mt-2 flex items-center gap-2">
                        <FranchiseBadge code={snapshot.highestBidderFranchise} size="sm" />
                        <span className="border-2 border-black bg-[#FFE600] px-3 py-0.5 font-mono-num text-xl font-extrabold text-black">
                          {formatCrores(snapshot.currentBidLakhs)}
                        </span>
                      </div>
                    )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Category / Slot Line */}
            <div className="mb-2 flex items-center justify-between gap-2 border-b-2 border-black pb-1.5">
              {currentSlot ? (
                <span className="truncate font-display text-[11px] font-bold">
                  <span className="mr-1.5 border border-black bg-[#FFE600] px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-black">
                    LOT {currentSlot.setNo}/{snapshot.slots.length} ({currentSlot.setCode})
                  </span>
                  {currentSlot.categoryName}
                </span>
              ) : (
                <span className="border border-black bg-[#FF6B00] px-1.5 py-0.5 font-display text-[10px] font-bold text-black">
                  ⚡ ACCELERATED
                </span>
              )}
              <span className="shrink-0 font-mono-num text-[10px] font-bold text-[var(--text-muted)]">
                {slotRemainingCount} left
              </span>
            </div>

            {/* Player Image + Name + Role/Nationality/Base */}
            <div className="flex items-center gap-2.5">
              <PlayerAvatar
                fullName={currentPlayer.fullName}
                country={currentPlayer.country}
                isOverseas={currentPlayer.isOverseas}
                role={currentPlayer.specialism}
                teamHint={currentPlayer.ipl2026Team}
                imageUrl={currentPlayer.imageUrl}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <h1 className="truncate font-poster text-2xl uppercase leading-none">
                  {currentPlayer.fullName}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                  <span className="border border-black bg-[#FFE600] px-1 text-black">
                    {currentPlayer.specialism}
                  </span>
                  <span
                    className={`border border-black px-1 ${
                      currentPlayer.isOverseas
                        ? 'bg-[#FF2E4C] text-white'
                        : 'bg-[#0057E2] text-white'
                    }`}
                  >
                    {currentPlayer.isOverseas ? currentPlayer.country : 'India'}
                  </span>
                  <span className="font-mono-num text-[var(--text-muted)]">
                    Base {formatCrores(currentPlayer.basePriceLakhs)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPlayerDetails((v) => !v)}
                className="shrink-0 border border-black bg-[var(--bg-elevated)] px-2 py-1 font-display text-[9px] font-bold uppercase"
              >
                {showPlayerDetails ? 'Hide' : 'Stats'}
              </button>
            </div>

            {showPlayerDetails && (
              <div className="mt-2 grid grid-cols-3 gap-1 border-t border-black/40 pt-2 text-[10px]">
                <div>
                  Age: <strong>{currentPlayer.age ?? '—'}</strong>
                </div>
                <div>
                  Bat: <strong>{currentPlayer.battingStyle ?? '—'}</strong>
                </div>
                <div>
                  IPL: <strong>{currentPlayer.iplCaps ?? '—'}</strong>
                </div>
                <div className="col-span-3 truncate">
                  Bowl: <strong>{currentPlayer.bowlingStyle ?? '—'}</strong>
                </div>
              </div>
            )}

            {/* 4-5. Current Bid + Highest Bidder + Countdown */}
            <div className="mt-2.5 border-2 border-black bg-[#101010] px-3 py-2 text-white">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[9px] font-bold uppercase tracking-widest text-[#FFE600]">
                    {snapshot.currentBidLakhs !== null ? 'CURRENT BID' : 'OPENING BASE'}
                  </div>
                  <div className="font-mono-num text-3xl font-extrabold leading-tight">
                    {formatCrores(snapshot.currentBidLakhs ?? currentPlayer.basePriceLakhs)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] font-bold uppercase text-[#B3B3A8]">
                    Highest Bidder
                  </div>
                  {snapshot.highestBidderFranchise ? (
                    <div className="mt-0.5 inline-flex items-center gap-1 border border-black bg-[#FFE600] px-2 py-0.5 text-black">
                      <FranchiseBadge code={snapshot.highestBidderFranchise} size="xs" />
                      <span className="max-w-[75px] truncate font-display text-[10px] font-bold">
                        {highestBidderName}
                      </span>
                    </div>
                  ) : (
                    <div className="text-[11px] font-bold text-[#B3B3A8]">None yet</div>
                  )}
                </div>
              </div>

              <div className="mt-2">
                <div className="mb-0.5 flex items-center justify-between text-[10px] font-bold">
                  <span className="text-[#B3B3A8]">TIMER</span>
                  <span className={`font-mono-num ${timerColorText}`}>
                    {snapshot.phase === 'paused'
                      ? `PAUSED (${remainingSec}s)`
                      : `${remainingSec}s REMAINING`}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden border border-black bg-[#242424]">
                  <div
                    className={`h-full transition-all duration-100 ${timerColorBar}`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 7-8. HORIZONTALLY SCROLLABLE PARTICIPANTS STRIP + TAP-TO-EXPAND SQUAD */}
          <div className="neo-card p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase text-[var(--text-muted)]">
              <span>TEAMS &amp; PURSES (TAP TO VIEW SQUAD)</span>
              <span>{activeParticipants.length} active</span>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {activeParticipants.map((p) => {
                const code = p.franchiseCode!;
                const ledger = snapshot.ledgers[code];
                const isExpanded = expandedMobileTeam === code;
                const isLeading = snapshot.highestBidderParticipantId === p.id;
                const spentLakhs =
                  ledger.retainedSpendLakhs +
                  ledger.retentionDeductionLakhs +
                  ledger.auctionSpendLakhs;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setExpandedMobileTeam((prev) => (prev === code ? null : code))
                    }
                    className={`neo-card-sm shrink-0 min-w-[138px] px-2.5 py-2 text-left transition ${
                      isExpanded
                        ? 'ring-2 ring-[#FFE600]'
                        : isLeading
                          ? 'ring-2 ring-[#00F5A0]'
                          : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        <FranchiseBadge code={code} size="xs" />
                        {isLeading && (
                          <span className="bg-[#00F5A0] px-1 text-[8px] font-extrabold text-black">
                            LEAD
                          </span>
                        )}
                      </div>
                      <span className="flex items-center gap-1 font-mono-num text-[10px] font-bold">
                        <span>
                          {ledger.totalSquadCount}/{snapshot.settings.maxSquadSize}
                        </span>
                        <span className="text-[9px] text-[var(--text-muted)]" aria-hidden="true">
                          {isExpanded ? '▲' : '▼'}
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 truncate font-display text-[11px] font-bold">
                      {p.displayName} {p.id === me.id ? '(YOU)' : ''}
                    </div>
                    <div className="font-mono-num text-[10px] font-bold text-[#00F5A0]">
                      Left: {formatCrores(ledger.remainingPurseLakhs)}
                    </div>
                    <div className="font-mono-num text-[9px] text-[var(--text-muted)]">
                      Spent: {formatCrores(spentLakhs)}
                    </div>
                  </button>
                );
              })}
            </div>

            {expandedMobileParticipant && expandedMobileTeam && (
              <div className="mt-2 border-2 border-black">
                <SquadDropdownList
                  franchiseCode={expandedMobileTeam}
                  ownerName={expandedMobileParticipant.displayName}
                  squad={snapshot.ledgers[expandedMobileTeam].squad}
                  maxHeightClass="max-h-56"
                />
              </div>
            )}
          </div>

          {/* 9. COMPACT AUCTION ACTIVITY */}
          <div className="neo-card p-2.5 text-xs">
            <div className="mb-1.5 font-display text-[11px] font-bold uppercase text-[var(--text-muted)]">
              LIVE AUCTION ACTIVITY
            </div>
            <div className="space-y-1">
              {snapshot.currentPlayerBids.slice(0, 3).map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between border border-black/40 bg-[var(--bg-elevated)] px-2 py-1 text-[11px]"
                >
                  <div className="flex items-center gap-1.5">
                    <FranchiseBadge code={b.franchiseCode} size="xs" />
                    <span className="font-bold">{b.bidderName}</span>
                  </div>
                  <span className="font-mono-num font-bold text-[#FFE600]">
                    {formatCrores(b.amountLakhs)}
                  </span>
                </div>
              ))}
              {recentActivity.slice(0, 4).map((tx) => (
                <div
                  key={tx.id}
                  className="border-b border-black/25 pb-1 text-[10px] text-[var(--text-muted)]"
                >
                  {tx.description}
                </div>
              ))}
            </div>
          </div>

          {/* Mobile Footer Credit (clears fixed bottom bar thanks to pb-28) */}
          <div className="pt-1 text-center text-[11px] font-bold text-[var(--text-muted)]">
            Made with ❤️ by{' '}
            <span className="border border-black bg-[#FFE600] px-1.5 py-0.5 text-black">
              Irfan
            </span>
          </div>

          {/* FIXED STICKY BOTTOM BIDDING BAR ON MOBILE */}
          <div className="fixed bottom-0 left-0 right-0 z-30 border-t-[3px] border-[#FFE600] bg-[var(--bg-secondary)] px-2.5 py-2 shadow-[0_-4px_16px_rgba(0,0,0,0.65)]">
            {me.isSpectator ? (
              <div className="py-1 text-center font-display text-xs font-bold text-[#FFE600]">
                SPECTATOR MODE • BID {formatCrores(snapshot.currentBidLakhs ?? currentPlayer.basePriceLakhs)} • {remainingSec}s
              </div>
            ) : (
              <div className="mx-auto max-w-lg space-y-1.5">
                {snapshot.settings.autoBidEnabled &&
                  snapshot.phase === 'bidding' &&
                  showMobileAutoBid && (
                    <div className="flex items-center justify-between gap-2 border-b border-black pb-1.5 text-[11px]">
                      <input
                        type="number"
                        step="0.25"
                        min="0.5"
                        placeholder="Max ₹ Cr"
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
                        className="neo-btn bg-[#00F5A0] px-2.5 py-1 text-[10px] text-black"
                      >
                        SET MAX
                      </button>
                      {myAutoMax && (
                        <button
                          type="button"
                          onClick={() => {
                            setAutoBidInputCr('');
                            sendWs({ type: 'SET_AUTO_BID', maxLakhs: null });
                          }}
                          className="neo-btn bg-[#FF2E4C] px-2 py-1 text-[10px] text-white"
                        >
                          CLR
                        </button>
                      )}
                    </div>
                  )}

                {/* Status Line: Bid + Countdown + Purse */}
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {me.franchiseCode && <FranchiseBadge code={me.franchiseCode} size="xs" />}
                    {myLedger ? (
                      <span className="whitespace-nowrap shrink-0 font-mono-num text-[#00F5A0]">
                        {formatCrores(myLedger.remainingPurseLakhs)}{' '}
                        <span className="text-[var(--text-muted)]">• {remainingSec}s</span>
                      </span>
                    ) : (
                      <span className="whitespace-nowrap shrink-0 font-mono-num text-[var(--text-muted)]">
                        • {remainingSec}s
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {snapshot.highestBidderParticipantId === me.id ? (
                      <span className="whitespace-nowrap bg-[#00F5A0] px-1.5 py-0.5 text-[9px] font-extrabold text-black">
                        LEADING
                      </span>
                    ) : (
                      !eligibility.canBid &&
                      eligibility.reason && (
                        <span className="max-w-[140px] truncate bg-[#FF2E4C] px-1.5 py-0.5 text-[9px] text-white">
                          {eligibility.reason}
                        </span>
                      )
                    )}
                    {snapshot.settings.autoBidEnabled && snapshot.phase === 'bidding' && (
                      <button
                        type="button"
                        onClick={() => setShowMobileAutoBid((v) => !v)}
                        className={`inline-flex items-center gap-1 border border-black px-1.5 py-0.5 text-[9px] font-bold ${
                          myAutoMax
                            ? 'bg-[#00F5A0] text-black'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        }`}
                      >
                        <SlidersHorizontal className="h-2.5 w-2.5" />
                        {myAutoMax ? formatCrores(myAutoMax) : 'Auto'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Giant BID & PASS Row */}
                <div className="flex items-stretch gap-1.5">
                  <button
                    type="button"
                    disabled={!eligibility.canBid || snapshot.phase !== 'bidding'}
                    onClick={() => sendWs({ type: 'PLACE_BID' })}
                    className="neo-btn flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 bg-[#FFE600] px-3 py-2.5 text-sm text-black"
                  >
                    <Gavel className="h-4 w-4 shrink-0" />
                    <span className="whitespace-nowrap">
                      {eligibility.nextBidLakhs !== null
                        ? `BID ${formatCrores(eligibility.nextBidLakhs)}`
                        : 'PLACE BID'}
                    </span>
                  </button>

                  {quickJump2 && quickJump2 <= eligibility.maxSafeBidLakhs && (
                    <button
                      type="button"
                      disabled={!eligibility.canBid || snapshot.phase !== 'bidding'}
                      onClick={() => sendWs({ type: 'PLACE_BID', amountLakhs: quickJump2 })}
                      className="neo-btn shrink-0 inline-flex items-center gap-1 bg-[#FF6B00] px-2.5 py-2.5 text-xs text-black"
                    >
                      <Flame className="h-3.5 w-3.5 shrink-0" />
                      {formatCrores(quickJump2)}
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
                    className="neo-btn shrink-0 inline-flex items-center gap-1 bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
                  >
                    <Ban className="h-3.5 w-3.5 shrink-0" />
                    {iPassed ? 'PASSED' : 'PASS'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONFIRMATION MODALS */}
      <ConfirmModal
        open={confirmSkipOpen}
        title={`Skip Lot ${currentSlot?.setNo ?? ''}?`}
        description={`All remaining pending players in ${currentSlot?.categoryName ?? 'this lot'} will move to the Skipped Pool, and the auction will advance to the next lot.`}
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
        description="Ending the auction locks all current squads and moves the room to the Final Results & Squad Comparison screen."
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
