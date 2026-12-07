import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Database,
  Gavel,
  Home,
  Menu,
  Moon,
  SlidersHorizontal,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useArenaStore } from '@/store/useArenaStore';
import { BrandLogo } from './BrandLogo';

export const Navbar: React.FC = () => {
  const location = useLocation();
  const theme = useArenaStore((s) => s.theme);
  const toggleTheme = useArenaStore((s) => s.toggleTheme);
  const soundPrefs = useArenaStore((s) => s.soundPrefs);
  const toggleMute = useArenaStore((s) => s.toggleMute);
  const updateSoundPrefs = useArenaStore((s) => s.updateSoundPrefs);
  const snapshot = useArenaStore((s) => s.snapshot);
  const wsStatus = useArenaStore((s) => s.wsStatus);

  const [audioOpen, setAudioOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/rooms', label: 'Rooms & Lobby', icon: Users },
    { to: '/data-import', label: 'Dataset & Import', icon: Database },
  ];

  return (
    <header className="sticky top-0 z-40 border-b-[3px] border-black bg-[var(--bg-secondary)]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-2.5 py-2 sm:gap-3 sm:px-4 sm:py-3">
        <Link to="/" className="no-underline shrink-0">
          <BrandLogo />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-2 md:flex">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`neo-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs no-underline ${
                  active
                    ? 'bg-[#FFE600] text-black'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
          {snapshot && (
            <Link
              to={`/room/${snapshot.code}`}
              className="neo-btn inline-flex items-center gap-2 bg-[#FF6B00] px-3.5 py-2 text-xs text-black no-underline"
            >
              <Gavel className="h-3.5 w-3.5" />
              Room {snapshot.code}
              <span
                className={`h-2 w-2 rounded-full border border-black ${
                  wsStatus === 'connected' ? 'bg-[#00F5A0]' : 'bg-[#FF2E4C]'
                }`}
              />
            </Link>
          )}
        </nav>

        {/* Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Sound Toggle + Sliders */}
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={toggleMute}
              title={soundPrefs.enabled ? 'Mute auction sounds' : 'Unmute auction sounds'}
              className={`neo-btn inline-flex items-center gap-1.5 px-2 py-1.5 text-xs sm:px-3 sm:py-2 ${
                soundPrefs.enabled
                  ? 'bg-[#00F5A0] text-black'
                  : 'bg-[#FF2E4C] text-white'
              }`}
            >
              {soundPrefs.enabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">{soundPrefs.enabled ? 'SFX ON' : 'MUTED'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAudioOpen((v) => !v)}
              aria-label="Audio volume controls"
              className="neo-btn ml-1 bg-[var(--bg-elevated)] p-1.5 text-[var(--text-primary)] sm:p-2"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>

            {audioOpen && (
              <div className="neo-card absolute right-0 top-12 z-50 w-64 p-4">
                <div className="mb-3 flex items-center justify-between border-b-2 border-black pb-2">
                  <span className="font-display text-xs font-bold uppercase">Audio Mixer</span>
                  <button
                    type="button"
                    onClick={() => setAudioOpen(false)}
                    className="text-xs font-bold hover:text-[#FFE600]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {(
                  [
                    ['masterVolume', 'Master Volume'],
                    ['bidVolume', 'Bid & Outbid Alerts'],
                    ['timerVolume', 'Countdown Ticks'],
                    ['fxVolume', 'Hammer & Fanfare'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="mb-2.5 block text-xs font-bold">
                    <div className="mb-1 flex justify-between">
                      <span>{label}</span>
                      <span className="font-mono-num">{Math.round(soundPrefs[key] * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(soundPrefs[key] * 100)}
                      onChange={(e) => updateSoundPrefs({ [key]: Number(e.target.value) / 100 })}
                      className="w-full accent-[#FF6B00]"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle light and dark theme"
            className="neo-btn inline-flex items-center gap-1.5 bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] sm:px-3 sm:py-2"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4 text-[#FFE600]" />
                <span className="hidden lg:inline">LIGHT</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-black" />
                <span className="hidden lg:inline">DARK</span>
              </>
            )}
          </button>

          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="neo-btn bg-[#FFE600] p-1.5 text-black md:hidden sm:p-2"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav */}
      {mobileMenuOpen && (
        <div className="flex flex-col gap-2 border-t-[3px] border-black bg-[var(--bg-primary)] p-4 md:hidden">
          {navLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className="neo-btn inline-flex items-center gap-2 bg-[var(--bg-secondary)] px-4 py-2.5 text-xs text-[var(--text-primary)] no-underline"
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          {snapshot && (
            <Link
              to={`/room/${snapshot.code}`}
              onClick={() => setMobileMenuOpen(false)}
              className="neo-btn inline-flex items-center gap-2 bg-[#FF6B00] px-4 py-2.5 text-xs text-black no-underline"
            >
              <Gavel className="h-4 w-4" />
              Active Room {snapshot.code}
            </Link>
          )}
        </div>
      )}
    </header>
  );
};
