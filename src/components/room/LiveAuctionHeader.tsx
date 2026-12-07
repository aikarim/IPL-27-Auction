import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  History,
  LayoutGrid,
  MessageSquare,
  Moon,
  Pause,
  Play,
  SkipForward,
  Square,
  Sun,
  Users,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type { RoomParticipant, RoomStateSnapshot } from '@shared/types';
import { useArenaStore } from '@/store/useArenaStore';

interface LiveAuctionHeaderProps {
  snapshot: RoomStateSnapshot;
  me: RoomParticipant;
  unreadChatCount: number;
  onToggleChat: () => void;
  onPause: () => void;
  onResume: () => void;
  onRequestSkip: () => void;
  onRequestEnd: () => void;
}

export const LiveAuctionHeader: React.FC<LiveAuctionHeaderProps> = ({
  snapshot,
  me,
  unreadChatCount,
  onToggleChat,
  onPause,
  onResume,
  onRequestSkip,
  onRequestEnd,
}) => {
  const theme = useArenaStore((s) => s.theme);
  const toggleTheme = useArenaStore((s) => s.toggleTheme);
  const soundPrefs = useArenaStore((s) => s.soundPrefs);
  const toggleMute = useArenaStore((s) => s.toggleMute);
  const wsStatus = useArenaStore((s) => s.wsStatus);
  const setRoomActiveTab = useArenaStore((s) => s.setRoomActiveTab);

  const [hostMenuOpen, setHostMenuOpen] = useState(false);

  const playerCount = snapshot.participants.filter((p) => !p.isSpectator).length;
  const hasActiveSlot = snapshot.currentSlotNo !== null;

  return (
    <header className="relative z-40 shrink-0 border-b-[3px] border-black bg-[var(--bg-secondary)] px-2.5 py-1.5 sm:px-4">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2">
        {/* Left: Compact Logo + Room Name/Code + Participant Count */}
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to="/"
            title="IPL Auction Arena Home"
            className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-black bg-[#FFE600] shadow-[2px_2px_0px_#000]"
          >
            <svg viewBox="0 0 64 64" className="h-5 w-5" fill="none" aria-hidden="true">
              <path d="M16 48L35 29" stroke="#101010" strokeWidth="7" strokeLinecap="square" />
              <rect
                x="31"
                y="11"
                width="20"
                height="11"
                rx="1.5"
                transform="rotate(45 31 11)"
                fill="#FF6B00"
                stroke="#101010"
                strokeWidth="3"
              />
              <circle cx="48" cy="46" r="9" fill="#FF2E4C" stroke="#101010" strokeWidth="3" />
            </svg>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-display text-xs font-bold uppercase sm:text-sm">
                {snapshot.settings.roomName}
              </span>
              <span className="hidden border border-black bg-[#FFE600] px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-black sm:inline-block">
                {snapshot.code}
              </span>
              <span
                className={`h-2 w-2 shrink-0 rounded-full border border-black ${
                  wsStatus === 'connected' ? 'bg-[#00F5A0]' : 'bg-[#FF2E4C]'
                }`}
                title={wsStatus === 'connected' ? 'Server synced' : 'Reconnecting'}
              />
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-[var(--text-muted)]">
              <span className="sm:hidden font-mono-num text-[#FFE600]">{snapshot.code}</span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-2.5 w-2.5" />
                {playerCount}/{snapshot.settings.maxParticipants}
              </span>
              {snapshot.phase === 'paused' && (
                <span className="bg-[#FF2E4C] px-1 text-[9px] text-white">PAUSED</span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Compact Nav Tabs + Host Controls + Sound + Theme */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {/* Quick View Switchers (Squads, History, Results) */}
          <button
            type="button"
            onClick={() => setRoomActiveTab('squads')}
            title="Team Dashboard"
            className="neo-btn inline-flex items-center gap-1 bg-[var(--bg-elevated)] px-2 py-1 text-[10px] text-[var(--text-primary)] sm:px-2.5 sm:text-[11px]"
          >
            <LayoutGrid className="h-3 w-3" />
            <span className="hidden md:inline">Squads</span>
          </button>
          <button
            type="button"
            onClick={() => setRoomActiveTab('history')}
            title="Auction History"
            className="neo-btn hidden sm:inline-flex items-center gap-1 bg-[var(--bg-elevated)] px-2 py-1 text-[10px] text-[var(--text-primary)] sm:px-2.5 sm:text-[11px]"
          >
            <History className="h-3 w-3" />
            <span className="hidden md:inline">History</span>
          </button>
          <button
            type="button"
            onClick={() => setRoomActiveTab('results')}
            title="Results & Export"
            className="neo-btn hidden sm:inline-flex items-center gap-1 bg-[var(--bg-elevated)] px-2 py-1 text-[10px] text-[var(--text-primary)] sm:px-2.5 sm:text-[11px]"
          >
            <BarChart3 className="h-3 w-3" />
            <span className="hidden md:inline">Results</span>
          </button>

          {/* Chat Button (with unread badge) */}
          <button
            type="button"
            onClick={onToggleChat}
            title="Toggle Chat"
            className="neo-btn relative inline-flex items-center gap-1 bg-[var(--bg-elevated)] px-2 py-1 text-[10px] text-[var(--text-primary)] sm:px-2.5 sm:text-[11px]"
          >
            <MessageSquare className="h-3 w-3 text-[#FFE600]" />
            <span className="hidden md:inline">Chat</span>
            {unreadChatCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center border border-black bg-[#FF2E4C] px-1 font-mono-num text-[9px] font-extrabold text-white">
                {unreadChatCount > 99 ? '99+' : unreadChatCount}
              </span>
            )}
          </button>

          {/* Host Controls inline on desktop, compact dropdown on mobile */}
          {me.isHost && (
            <>
              <div className="hidden lg:flex items-center gap-1">
                {snapshot.phase === 'paused' ? (
                  <button
                    type="button"
                    onClick={onResume}
                    className="neo-btn inline-flex items-center gap-1 bg-[#00F5A0] px-2.5 py-1 text-[11px] text-black"
                  >
                    <Play className="h-3 w-3" /> Resume
                  </button>
                ) : (
                  (snapshot.phase === 'bidding' || snapshot.phase === 'slot_intro') && (
                    <button
                      type="button"
                      onClick={onPause}
                      className="neo-btn inline-flex items-center gap-1 bg-[#FFE600] px-2.5 py-1 text-[11px] text-black"
                    >
                      <Pause className="h-3 w-3" /> Pause
                    </button>
                  )
                )}
                {hasActiveSlot && (
                  <button
                    type="button"
                    onClick={onRequestSkip}
                    className="neo-btn inline-flex items-center gap-1 bg-[#FF6B00] px-2.5 py-1 text-[11px] text-black"
                  >
                    <SkipForward className="h-3 w-3" /> Skip Slot
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRequestEnd}
                  className="neo-btn inline-flex items-center gap-1 bg-[#FF2E4C] px-2.5 py-1 text-[11px] text-white"
                >
                  <Square className="h-3 w-3" /> End
                </button>
              </div>

              <div className="relative lg:hidden">
                <button
                  type="button"
                  onClick={() => setHostMenuOpen((v) => !v)}
                  className="neo-btn inline-flex items-center gap-1 bg-[#FF6B00] px-2 py-1 text-[10px] text-black"
                  aria-label="Host Controls"
                >
                  <Wrench className="h-3 w-3" />
                  <span className="hidden sm:inline">Host</span>
                </button>
                {hostMenuOpen && (
                  <div className="neo-card absolute right-0 top-9 z-50 flex w-44 flex-col gap-1.5 p-2.5">
                    {snapshot.phase === 'paused' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setHostMenuOpen(false);
                          onResume();
                        }}
                        className="neo-btn flex items-center gap-1.5 bg-[#00F5A0] px-2.5 py-1.5 text-[11px] text-black"
                      >
                        <Play className="h-3 w-3" /> Resume Auction
                      </button>
                    ) : (
                      (snapshot.phase === 'bidding' || snapshot.phase === 'slot_intro') && (
                        <button
                          type="button"
                          onClick={() => {
                            setHostMenuOpen(false);
                            onPause();
                          }}
                          className="neo-btn flex items-center gap-1.5 bg-[#FFE600] px-2.5 py-1.5 text-[11px] text-black"
                        >
                          <Pause className="h-3 w-3" /> Pause Auction
                        </button>
                      )
                    )}
                    {hasActiveSlot && (
                      <button
                        type="button"
                        onClick={() => {
                          setHostMenuOpen(false);
                          onRequestSkip();
                        }}
                        className="neo-btn flex items-center gap-1.5 bg-[#FF6B00] px-2.5 py-1.5 text-[11px] text-black"
                      >
                        <SkipForward className="h-3 w-3" /> Skip Slot
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setHostMenuOpen(false);
                        onRequestEnd();
                      }}
                      className="neo-btn flex items-center gap-1.5 bg-[#FF2E4C] px-2.5 py-1.5 text-[11px] text-white"
                    >
                      <Square className="h-3 w-3" /> End Auction
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHostMenuOpen(false);
                        setRoomActiveTab('history');
                      }}
                      className="neo-btn flex items-center gap-1.5 bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px]"
                    >
                      <History className="h-3 w-3" /> History
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHostMenuOpen(false);
                        setRoomActiveTab('results');
                      }}
                      className="neo-btn flex items-center gap-1.5 bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px]"
                    >
                      <BarChart3 className="h-3 w-3" /> Results
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={toggleMute}
            title={soundPrefs.enabled ? 'Mute sound' : 'Unmute sound'}
            className={`neo-btn p-1.5 text-xs ${
              soundPrefs.enabled ? 'bg-[#00F5A0] text-black' : 'bg-[#FF2E4C] text-white'
            }`}
          >
            {soundPrefs.enabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="neo-btn bg-[var(--bg-elevated)] p-1.5 text-[var(--text-primary)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5 text-[#FFE600]" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-black" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
