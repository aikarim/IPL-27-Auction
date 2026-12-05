import React, { useState } from 'react';
import { FRANCHISE_MAP } from '@shared/franchises';
import type { FranchiseCode, PlayerRole } from '@shared/types';

interface PlayerAvatarProps {
  fullName: string;
  country: string;
  isOverseas: boolean;
  role: PlayerRole | null;
  teamHint?: string | null;
  imageUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

const COUNTRY_BADGES: Record<string, string> = {
  India: 'IND',
  'South Africa': 'RSA',
  'New Zealand': 'NZ',
  Australia: 'AUS',
  England: 'ENG',
  'Sri Lanka': 'SL',
  'West Indies': 'WI',
  Afghanistan: 'AFG',
  USA: 'USA',
  Zimbabwe: 'ZIM',
  Overseas: 'OS',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  fullName,
  country,
  isOverseas,
  role,
  teamHint,
  imageUrl,
  size = 'md',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const franchise =
    teamHint && teamHint in FRANCHISE_MAP
      ? FRANCHISE_MAP[teamHint as FranchiseCode]
      : null;

  const jerseyBg = franchise?.primaryColor ?? (isOverseas ? '#FF6B00' : '#0057E2');
  const jerseyTrim = franchise?.secondaryColor ?? '#FFE600';
  const jerseyText = franchise?.textOnPrimary ?? '#FFFFFF';

  const boxClass =
    size === 'sm'
      ? 'h-12 w-12 text-sm'
      : size === 'lg'
        ? 'h-32 w-32 sm:h-40 sm:w-40 text-4xl'
        : 'h-20 w-20 text-xl';

  if (imageUrl && !imgFailed) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden border-[3px] border-black bg-[var(--bg-elevated)] shadow-[4px_4px_0px_#000] ${boxClass}`}
      >
        <img
          src={imageUrl}
          alt={fullName}
          className="h-full w-full object-cover"
          onError={() => setImgFailed(true)}
        />
        <span className="absolute bottom-1 right-1 bg-black px-1 py-0.5 font-mono-num text-[9px] font-bold text-[#FFE600]">
          {COUNTRY_BADGES[country] ?? country.slice(0, 3).toUpperCase()}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 flex flex-col items-center justify-center overflow-hidden border-[3px] border-black shadow-[4px_4px_0px_#000] select-none ${boxClass}`}
      style={{ backgroundColor: jerseyBg, color: jerseyText }}
    >
      {/* Jersey diagonal sash */}
      <div
        className="absolute -right-4 -top-4 h-12 w-12 rotate-45 opacity-85 border-2 border-black"
        style={{ backgroundColor: jerseyTrim }}
      />
      <div className="relative z-10 font-poster leading-none tracking-wide">
        {getInitials(fullName)}
      </div>
      {size !== 'sm' && (
        <div className="relative z-10 mt-1.5 flex items-center gap-1">
          <span className="border border-black bg-black px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#FFE600]">
            {COUNTRY_BADGES[country] ?? country.slice(0, 3).toUpperCase()}
          </span>
          {role && size === 'lg' && (
            <span className="border border-black bg-white px-1.5 py-0.5 font-display text-[10px] font-bold text-black">
              {role === 'ALL-ROUNDER' ? 'AR' : role === 'WICKETKEEPER' ? 'WK' : role.slice(0, 3)}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
