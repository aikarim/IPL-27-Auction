import React from 'react';
import { FRANCHISE_MAP } from '@shared/franchises';
import type { FranchiseCode } from '@shared/types';

interface FranchiseBadgeProps {
  code: FranchiseCode;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showName?: boolean;
}

export const FranchiseBadge: React.FC<FranchiseBadgeProps> = ({
  code,
  size = 'md',
  showName = false,
}) => {
  const info = FRANCHISE_MAP[code];
  const dims =
    size === 'xs'
      ? 'h-6 min-w-9 text-[10px] px-1.5'
      : size === 'sm'
        ? 'h-8 min-w-11 text-xs px-2'
        : size === 'lg'
          ? 'h-14 min-w-16 text-lg px-3'
          : 'h-10 min-w-12 text-sm px-2.5';

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`relative inline-flex items-center justify-center font-display font-bold border-[2.5px] border-black shadow-[2px_2px_0px_#000] ${dims}`}
        style={{
          backgroundColor: info.primaryColor,
          color: info.textOnPrimary,
        }}
        title={info.name}
      >
        <span
          className="absolute bottom-0 left-0 right-0 h-1"
          style={{ backgroundColor: info.secondaryColor }}
        />
        <span className="relative z-10 tracking-wider">{info.code}</span>
      </span>
      {showName && (
        <span className="font-display font-bold text-sm sm:text-base tracking-tight">
          {info.name}
        </span>
      )}
    </span>
  );
};
