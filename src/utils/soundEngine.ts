/**
 * Procedural Broadcast Sound Synthesizer via Web Audio API.
 * - Never autoplays before user gesture
 * - Respects persistent global mute & per-channel volume settings
 */

export interface SoundPreferences {
  enabled: boolean;
  masterVolume: number; // 0..1
  bidVolume: number; // 0..1
  timerVolume: number; // 0..1
  fxVolume: number; // 0..1
}

const STORAGE_KEY = 'ipl-arena-sound-prefs';

export const DEFAULT_SOUND_PREFS: SoundPreferences = {
  enabled: true,
  masterVolume: 0.75,
  bidVolume: 0.85,
  timerVolume: 0.65,
  fxVolume: 0.9,
};

export function loadSoundPrefs(): SoundPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SOUND_PREFS;
    return { ...DEFAULT_SOUND_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SOUND_PREFS;
  }
}

export function saveSoundPrefs(prefs: SoundPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

class AuctionSoundEngine {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private prefs: SoundPreferences = loadSoundPrefs();

  public getPrefs(): SoundPreferences {
    return this.prefs;
  }

  public setPrefs(next: Partial<SoundPreferences>): SoundPreferences {
    this.prefs = { ...this.prefs, ...next };
    saveSoundPrefs(this.prefs);
    return this.prefs;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  private canPlay(channel: 'bid' | 'timer' | 'fx'): { ctx: AudioContext; gain: number } | null {
    if (!this.prefs.enabled || !this.unlocked || !this.ctx || this.ctx.state !== 'running') {
      return null;
    }
    const chanVol =
      channel === 'bid'
        ? this.prefs.bidVolume
        : channel === 'timer'
          ? this.prefs.timerVolume
          : this.prefs.fxVolume;
    const gain = Math.max(0, Math.min(1, this.prefs.masterVolume * chanVol));
    if (gain <= 0.01) return null;
    return { ctx: this.ctx, gain };
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    endFreq?: number
  ): void {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public playAuctionOpen(): void {
    const p = this.canPlay('fx');
    if (!p) return;
    [392, 493.88, 587.33, 783.99].forEach((freq, i) => {
      this.playTone(p.ctx, freq, 0.24, 'triangle', p.gain * 0.28, i * 0.08);
    });
  }

  public playPlayerReveal(): void {
    const p = this.canPlay('fx');
    if (!p) return;
    this.playTone(p.ctx, 260, 0.16, 'sine', p.gain * 0.2, 0, 520);
    this.playTone(p.ctx, 660, 0.18, 'triangle', p.gain * 0.22, 0.1);
  }

  public playBidPlaced(): void {
    const p = this.canPlay('bid');
    if (!p) return;
    this.playTone(p.ctx, 540, 0.09, 'square', p.gain * 0.16, 0, 740);
    this.playTone(p.ctx, 880, 0.11, 'triangle', p.gain * 0.22, 0.04);
  }

  public playOutbid(): void {
    const p = this.canPlay('bid');
    if (!p) return;
    this.playTone(p.ctx, 620, 0.11, 'sawtooth', p.gain * 0.15, 0, 420);
    this.playTone(p.ctx, 390, 0.15, 'sawtooth', p.gain * 0.15, 0.1);
  }

  public playTick(): void {
    const p = this.canPlay('timer');
    if (!p) return;
    this.playTone(p.ctx, 980, 0.04, 'sine', p.gain * 0.12, 0);
  }

  public playFinalWarning(): void {
    const p = this.canPlay('timer');
    if (!p) return;
    this.playTone(p.ctx, 1180, 0.06, 'square', p.gain * 0.16, 0);
    this.playTone(p.ctx, 1480, 0.06, 'square', p.gain * 0.16, 0.09);
  }

  public playSold(): void {
    const p = this.canPlay('fx');
    if (!p) return;
    // Double gavel slam + triumphant chord
    this.playTone(p.ctx, 160, 0.12, 'triangle', p.gain * 0.4, 0, 65);
    this.playTone(p.ctx, 190, 0.14, 'triangle', p.gain * 0.42, 0.14, 70);
    [523.25, 659.25, 783.99, 1046.5].forEach((freq) => {
      this.playTone(p.ctx, freq, 0.42, 'triangle', p.gain * 0.18, 0.24);
    });
  }

  public playUnsold(): void {
    const p = this.canPlay('fx');
    if (!p) return;
    this.playTone(p.ctx, 260, 0.18, 'sawtooth', p.gain * 0.16, 0, 190);
    this.playTone(p.ctx, 185, 0.28, 'sawtooth', p.gain * 0.16, 0.15, 130);
  }

  public playSlotComplete(): void {
    const p = this.canPlay('fx');
    if (!p) return;
    [440, 554.37, 659.25].forEach((f, idx) => {
      this.playTone(p.ctx, f, 0.2, 'triangle', p.gain * 0.22, idx * 0.09);
    });
  }

  public playAuctionWinner(): void {
    const p = this.canPlay('fx');
    if (!p) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.playTone(p.ctx, f, idx === notes.length - 1 ? 0.55 : 0.16, 'triangle', p.gain * 0.25, idx * 0.12);
    });
  }
}

export const soundEngine = new AuctionSoundEngine();
