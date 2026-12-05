import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-auto border-t-[3px] border-black bg-[var(--bg-secondary)] py-5 px-4">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 sm:flex-row">
        <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          IPL AUCTION ARENA • REAL-TIME CRICKET STRATEGY PLATFORM
        </div>
        <div className="font-display text-sm sm:text-base font-bold tracking-wide text-[var(--text-primary)]">
          Made with <span aria-label="love">❤️</span> by{' '}
          <span className="inline-block border-2 border-black bg-[#FFE600] px-2 py-0.5 text-black shadow-[2px_2px_0px_#000]">
            Irfan
          </span>
        </div>
      </div>
    </footer>
  );
};
