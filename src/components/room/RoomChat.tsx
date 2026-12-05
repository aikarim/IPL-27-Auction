import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import type { RoomStateSnapshot } from '@shared/types';
import { FranchiseBadge } from '@/components/FranchiseBadge';
import { useArenaStore } from '@/store/useArenaStore';

const REACTIONS = ['🔥', '🔨', '💰', '😱', '🏏', '👏'];

export const RoomChat: React.FC<{ snapshot: RoomStateSnapshot }> = ({ snapshot }) => {
  const sendWs = useArenaStore((s) => s.sendWs);
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [snapshot.messages.length]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    sendWs({ type: 'SEND_CHAT', kind: 'chat', content: clean });
    setDraft('');
  };

  return (
    <div className="neo-card flex h-[480px] flex-col">
      <div className="flex items-center justify-between border-b-[3px] border-black bg-[var(--bg-elevated)] px-4 py-2.5">
        <span className="flex items-center gap-2 font-display text-sm font-bold uppercase">
          <MessageSquare className="h-4 w-4 text-[#FFE600]" />
          ROOM WAR-ROOM CHAT
        </span>
        <span className="font-mono-num text-[11px] font-bold text-[var(--text-muted)]">
          {snapshot.messages.length} msgs
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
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
        <div ref={endRef} />
      </div>

      {/* Quick Emoji Reactions */}
      <div className="flex items-center justify-between gap-1 border-t-2 border-black bg-[var(--bg-elevated)] px-3 py-1.5">
        {REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => sendWs({ type: 'SEND_CHAT', kind: 'emoji', content: emoji })}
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
