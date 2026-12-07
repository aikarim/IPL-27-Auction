import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  BarChart3,
  Eye,
  Gavel,
  History,
  LayoutGrid,
  MessageSquare,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { fetchRoomSnapshot, joinRoomApi } from '@/lib/api';
import { useArenaStore } from '@/store/useArenaStore';
import { AuctionHistoryView } from '@/components/room/AuctionHistoryView';
import { AuctionStage } from '@/components/room/AuctionStage';
import { ResultsDashboard } from '@/components/room/ResultsDashboard';
import { RoomChat } from '@/components/room/RoomChat';
import { TeamDashboard } from '@/components/room/TeamDashboard';
import { UnsoldPoolStage } from '@/components/room/UnsoldPoolStage';
import { WaitingLobby } from '@/components/room/WaitingLobby';

export const RoomPage: React.FC = () => {
  const { code = '' } = useParams<{ code: string }>();
  const roomCode = code.toUpperCase();

  const snapshot = useArenaStore((s) => s.snapshot);
  const participantId = useArenaStore((s) => s.participantId);
  const wsStatus = useArenaStore((s) => s.wsStatus);
  const getSavedSession = useArenaStore((s) => s.getSavedSession);
  const setSessionCredentials = useArenaStore((s) => s.setSessionCredentials);
  const setSnapshot = useArenaStore((s) => s.setSnapshot);
  const connectRoomWs = useArenaStore((s) => s.connectRoomWs);
  const disconnectWs = useArenaStore((s) => s.disconnectWs);
  const pushToast = useArenaStore((s) => s.pushToast);
  const activeTab = useArenaStore((s) => s.roomActiveTab);
  const setActiveTab = useArenaStore((s) => s.setRoomActiveTab);

  const [showChat, setShowChat] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false
  );
  const [mobileLiveChatOpen, setMobileLiveChatOpen] = useState(false);
  const [seenMsgCount, setSeenMsgCount] = useState(0);

  useEffect(() => {
    setActiveTab('stage');
    return () => setActiveTab('stage');
  }, [roomCode, setActiveTab]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1280px)');
    const onChange = (e: MediaQueryListEvent) => setShowChat(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [roomNotFound, setRoomNotFound] = useState(false);
  const [needsJoinPrompt, setNeedsJoinPrompt] = useState(false);
  const [roomPreviewPhase, setRoomPreviewPhase] = useState<string>('waiting');
  const [roomPreviewName, setRoomPreviewName] = useState<string>('');

  const [joinName, setJoinName] = useState('');
  const [asSpectator, setAsSpectator] = useState(false);
  const [joining, setJoining] = useState(false);

  const totalMsgs = snapshot?.messages.length ?? 0;
  const isLiveAuctionPhase = Boolean(
    snapshot &&
      ['slot_intro', 'bidding', 'sold_reveal', 'unsold_reveal', 'paused'].includes(snapshot.phase)
  );
  const isCompactLiveView = isLiveAuctionPhase && activeTab === 'stage';

  useEffect(() => {
    if ((isCompactLiveView && mobileLiveChatOpen) || (!isCompactLiveView && showChat)) {
      setSeenMsgCount(totalMsgs);
    }
  }, [isCompactLiveView, mobileLiveChatOpen, showChat, totalMsgs]);

  const unreadCount = Math.max(0, totalMsgs - seenMsgCount);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setLoadingRoom(true);
      setRoomNotFound(false);
      setNeedsJoinPrompt(false);

      try {
        const remoteSnap = await fetchRoomSnapshot(roomCode);
        if (cancelled) return;
        setRoomPreviewPhase(remoteSnap.phase);
        setRoomPreviewName(remoteSnap.settings.roomName);
        if (remoteSnap.phase !== 'waiting') {
          setAsSpectator(true);
        }

        const saved = getSavedSession(roomCode);
        if (saved) {
          const rejoined = await joinRoomApi(roomCode, {
            displayName: saved.displayName,
            existingToken: saved.participantToken,
          });
          if (cancelled) return;
          setSessionCredentials(roomCode, {
            participantId: rejoined.participantId,
            participantToken: rejoined.participantToken,
            displayName: saved.displayName,
          });
          setSnapshot(rejoined.snapshot);
          setSeenMsgCount(rejoined.snapshot.messages.length);
          connectRoomWs(roomCode, rejoined.participantToken, rejoined.participantId);
          setLoadingRoom(false);
          return;
        }

        setNeedsJoinPrompt(true);
        setLoadingRoom(false);
      } catch {
        if (!cancelled) {
          setRoomNotFound(true);
          setLoadingRoom(false);
        }
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
      disconnectWs();
    };
  }, [roomCode]);

  const handleDirectJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinName.trim();
    if (clean.length < 2) {
      pushToast('error', 'Enter a display name (at least 2 characters)');
      return;
    }
    setJoining(true);
    try {
      const res = await joinRoomApi(roomCode, {
        displayName: clean,
        asSpectator,
      });
      setSessionCredentials(roomCode, {
        participantId: res.participantId,
        participantToken: res.participantToken,
        displayName: clean,
      });
      setSnapshot(res.snapshot);
      setSeenMsgCount(res.snapshot.messages.length);
      connectRoomWs(roomCode, res.participantToken, res.participantId);
      setNeedsJoinPrompt(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to join room');
    } finally {
      setJoining(false);
    }
  };

  if (loadingRoom) {
    return (
      <div className="bg-arena-grid flex min-h-[60vh] items-center justify-center px-4">
        <div className="neo-card p-8 text-center">
          <div className="font-poster text-2xl uppercase">CONNECTING TO ARENA {roomCode}...</div>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Syncing authoritative room state and team ledgers
          </p>
        </div>
      </div>
    );
  }

  if (roomNotFound) {
    return (
      <div className="bg-arena-grid flex min-h-[60vh] items-center justify-center px-4">
        <div className="neo-card max-w-md p-8 text-center">
          <div className="font-poster text-3xl uppercase text-[#FF2E4C]">ROOM NOT FOUND</div>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            No active auction room exists with code <strong>{roomCode}</strong>. Check the code or
            create a new room from the lobby.
          </p>
        </div>
      </div>
    );
  }

  if (needsJoinPrompt || !snapshot || !participantId) {
    const started = roomPreviewPhase !== 'waiting';
    return (
      <div className="bg-arena-grid flex min-h-[65vh] items-center justify-center px-4 py-10">
        <form onSubmit={handleDirectJoin} className="neo-card w-full max-w-md p-6">
          <div className="mb-4 border-b-[3px] border-black pb-3">
            <span className="neo-badge bg-[#FFE600] px-2.5 py-0.5 text-xs text-black">
              INVITATION CODE: {roomCode}
            </span>
            <h1 className="mt-2 font-poster text-3xl uppercase">{roomPreviewName}</h1>
          </div>

          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold uppercase">Your Manager Name</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={30}
                placeholder="Enter your name"
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                className="neo-input w-full text-sm"
              />
            </label>

            <label className="neo-card-sm flex cursor-pointer items-center justify-between p-3 text-xs font-bold">
              <span className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-[#FFE600]" />
                {started ? 'Join as Spectator (Auction already live)' : 'Join as Spectator'}
              </span>
              <input
                type="checkbox"
                checked={started ? true : asSpectator}
                disabled={started}
                onChange={(e) => setAsSpectator(e.target.checked)}
                className="h-4 w-4 accent-[#FFE600]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={joining}
            className="neo-btn mt-5 w-full bg-[#00F5A0] py-3 text-sm text-black"
          >
            {joining ? 'ENTERING ROOM...' : started ? 'WATCH LIVE AUCTION →' : 'JOIN AUCTION ROOM →'}
          </button>
        </form>
      </div>
    );
  }

  const me = snapshot.participants.find((p) => p.id === participantId) ?? {
    id: participantId,
    roomId: snapshot.id,
    displayName: 'Removed',
    isHost: false,
    isSpectator: true,
    franchiseCode: null,
    connected: false,
    joinedAt: Date.now(),
    lastSeenAt: Date.now(),
  };

  if (isCompactLiveView) {
    return (
      <>
        <AuctionStage
          snapshot={snapshot}
          me={me}
          unreadChatCount={unreadCount}
          mobileChatOpen={mobileLiveChatOpen}
          onToggleMobileChat={() => setMobileLiveChatOpen((v) => !v)}
          onChatOpened={() => setSeenMsgCount(totalMsgs)}
        />
        {mobileLiveChatOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-2 sm:items-center lg:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileLiveChatOpen(false);
            }}
          >
            <RoomChat
              snapshot={snapshot}
              onClose={() => setMobileLiveChatOpen(false)}
              className="h-[78vh] max-h-[540px] w-full max-w-md"
            />
          </div>
        )}
      </>
    );
  }

  return (
    <div className="bg-arena-grid px-2.5 py-3 sm:px-5 sm:py-4">
      <div className="mx-auto max-w-[1440px]">
        {/* Room Navigation & Live Status Bar */}
        <div className="mb-3 flex flex-col gap-2 sm:mb-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
          <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-1 sm:items-center">
            {[
              { id: 'stage', shortLabel: 'Stage', label: 'Auction Stage', icon: Gavel },
              { id: 'squads', shortLabel: 'Squads', label: 'Team Dashboard', icon: LayoutGrid },
              { id: 'history', shortLabel: 'History', label: 'Auction History', icon: History },
              { id: 'results', shortLabel: 'Results', label: 'Results & Export', icon: BarChart3 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`neo-btn inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[10px] sm:justify-start sm:gap-1.5 sm:px-4 sm:py-2 sm:text-xs ${
                    active
                      ? 'bg-[#FFE600] text-black'
                      : 'bg-[var(--bg-secondary)] text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="truncate sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <span
              className={`neo-badge inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] sm:px-3 sm:py-1.5 sm:text-[11px] ${
                wsStatus === 'connected' ? 'bg-[#00F5A0] text-black' : 'bg-[#FF2E4C] text-white'
              }`}
            >
              {wsStatus === 'connected' ? (
                <Wifi className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              ) : (
                <WifiOff className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              )}
              <span className="hidden sm:inline">
                {wsStatus === 'connected' ? 'LIVE SYNCED' : 'RECONNECTING...'}
              </span>
              <span className="sm:hidden">{wsStatus === 'connected' ? 'LIVE' : 'RETRY'}</span>
            </span>

            <button
              type="button"
              onClick={() => setShowChat((v) => !v)}
              className="neo-btn relative inline-flex items-center gap-1.5 bg-[var(--bg-secondary)] px-3 py-1.5 text-[11px] text-[var(--text-primary)] sm:py-2 sm:text-xs"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#FFE600]" />
              <span>{showChat ? 'Hide Chat' : 'Chat'}</span>
              {!showChat && unreadCount > 0 && (
                <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center border border-black bg-[#FF2E4C] px-1 font-mono-num text-[10px] font-extrabold text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Main Split Layout: Stage/Tab + Desktop Sticky Chat */}
        <div className={`grid gap-4 ${showChat ? 'xl:grid-cols-12' : ''}`}>
          <div className={showChat ? 'xl:col-span-9' : ''}>
            {activeTab === 'stage' && (
              <>
                {snapshot.phase === 'waiting' && <WaitingLobby snapshot={snapshot} me={me} />}
                {snapshot.phase === 'unsold_pool' && <UnsoldPoolStage snapshot={snapshot} me={me} />}
                {snapshot.phase === 'completed' && <ResultsDashboard snapshot={snapshot} />}
              </>
            )}
            {activeTab === 'squads' && <TeamDashboard snapshot={snapshot} me={me} />}
            {activeTab === 'history' && <AuctionHistoryView snapshot={snapshot} />}
            {activeTab === 'results' && <ResultsDashboard snapshot={snapshot} />}
          </div>

          {/* Desktop Docked Chat (xl+) */}
          {showChat && (
            <div className="hidden xl:block xl:col-span-3">
              <div className="sticky top-[74px]">
                <RoomChat
                  snapshot={snapshot}
                  className="h-[calc(100vh-120px)] min-h-[420px] max-h-[640px]"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile / Tablet Slide-Up Chat Overlay (< xl) — zero page scroll disturbance */}
      {showChat && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-2 sm:items-center xl:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowChat(false);
          }}
        >
          <RoomChat
            snapshot={snapshot}
            onClose={() => setShowChat(false)}
            className="h-[78vh] max-h-[540px] w-full max-w-md"
          />
        </div>
      )}
    </div>
  );
};
