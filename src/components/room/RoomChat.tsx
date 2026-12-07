import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, MessageSquare, Send, X } from 'lucide-react';
import type { RoomStateSnapshot } from '@shared/types';
import { FranchiseBadge } from '@/components/FranchiseBadge';
import { useArenaStore } from '@/store/useArenaStore';

const REACTIONS = ['🔥', '🔨', '💰', '😱', '🏏', '👏'];

interface RoomChatProps {
  snapshot: RoomStateSnapshot;
  onClose?: () => void;
  className?: string;
}

export const RoomChat: React.FC<RoomChatProps> = ({ snapshot, onClose, className = '' }) => {
  const sendWs = useArenaStore((s) => s.sendWs);
  const [draft, setDraft] = useState('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const prevMsgCountRef = useRef(snapshot.messages.length);

  // Scroll ONLY the internal chat container — NEVER scrollIntoView (which scrolls the window!)
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const added = snapshot.messages.length > prevMsgCountRef.current;
    prevMsgCountRef.current = snapshot.messages.length;

    if (added && isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    } else if (added && !isNearBottomRef.current) {
      setShowScrollBottom(true);
    }
  }, [snapshot.messages.length]);

  // Initial scroll inside box only on mount
  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setShowScrollBottom(false);
    }
  };

  const jumpToBottom = () => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    isNearBottomRef.current = true;
    sendWs({ type: 'SEND_CHAT', kind: 'chat', content: clean });
    setDraft('');
  };

  return (
    <div className={`neo-card flex h-[480px] flex-col ${className}`}>
      <div className="flex items-center justify-between border-b-[3px] border-black bg-[var(--bg-elevated)] px-3.5 py-2.5">
        <span className="flex items-center gap-2 font-display text-sm font-bold uppercase">
          <MessageSquare className="h-4 w-4 text-[#FFE600]" />
          WAR-ROOM CHAT
        </span>
        <div className="flex items-center gap-2">
          <span className="font-mono-num text-[11px] font-bold text-[var(--text-muted)]">
            {snapshot.messages.length} msgs
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat"
              className="border-2 border-black bg-[#FF2E4C] p-1 text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages (isolated scroll container) */}
      <div className="relative flex-1 overflow-hidden">
        <div
          ref={listRef}
          onScroll={handleScroll}
          className="h-full space-y-2 overflow-y-auto overscroll-contain p-3 text-xs"
        >
          {snapshot.messages.map((m) => {
            if (m.kind === 'system') {
              return (
                <div
                  key={m.id}
                  className="border-l-[3px] border-[#FFE600] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-muted)]"
                >
                  {m.content}
                </div>
              );
            }
            return (
              <div key={m.id} className="neo-card-sm px-2.5 py-2">
                <div className="flex items-center gap-1.5">
                  {m.franchiseCode && <FranchiseBadge code={m.franchiseCode} size="xs" />}
                  <span className="font-display font-bold">{m.senderName}</span>
                </div>
                <div className={`mt-1 ${m.kind === 'emoji' ? 'text-2xl' : 'text-xs leading-relaxed'}`}>
                  {m.content}
                </div>
              </div>
            );
          })}
        </div>

        {showScrollBottom && (
          <button
            type="button"
            onClick={jumpToBottom}
            className="neo-badge absolute bottom-2 right-3 inline-flex items-center gap-1 bg-[#FFE600] px-2.5 py-1 text-[10px] text-black cursor-pointer"
          >
            <ArrowDown className="h-3 w-3" /> Latest
          </button>
        )}
      </div>

      {/* Quick Emoji Reactions */}
      <div className="flex items-center justify-between gap-1 border-t-2 border-black bg-[var(--bg-elevated)] px-3 py-1.5">
        {REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              isNearBottomRef.current = true;
              sendWs({ type: 'SEND_CHAT', kind: 'emoji', content: emoji });
            }}
            className="border-2 border-black bg-[var(--bg-secondary)] px-2 py-0.5 text-base hover:-translate-y-0.5 transition cursor-pointer"
            title={`React ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="flex gap-2 border-t-[3px] border-black p-2.5">
        <input
          type="text"
          maxLength={350}
          placeholder="Trash talk or call out bids..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="neo-input flex-1 py-1.5 text-xs"
        />
        <button
          type="submit"
          className="neo-btn bg-[#FFE600] px-3 py-1.5 text-xs text-black"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};
