import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false }) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center border-[3px] border-black bg-[#FFE600] shadow-[3px_3px_0px_#000]">
        <svg viewBox="0 0 64 64" className="h-6 w-6 sm:h-8 sm:w-8" fill="none" aria-hidden="true">
          <path d="M16 48L35 29" stroke="#101010" strokeWidth="6.5" strokeLinecap="square" />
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
          <path d="M43 41C45 45 48 48 53 50" stroke="#FFE600" strokeWidth="2" strokeDasharray="2 2" />
          <rect x="9" y="50" width="24" height="6" fill="#101010" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-sm sm:text-xl font-bold tracking-tight text-[var(--text-primary)]">
            IPL AUCTION{' '}
            <span className="inline-block bg-[#FF6B00] px-1.5 py-0.5 text-black border-2 border-black">
              ARENA
            </span>
          </div>
          <div className="hidden sm:block text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--text-muted)] mt-0.5">
            REAL-TIME MOCK AUCTION
          </div>
        </div>
      )}
    </div>
  );
};
