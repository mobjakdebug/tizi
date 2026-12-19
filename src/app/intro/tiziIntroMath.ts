export interface IntroSkipParams {
  reducedMotionPref?: boolean;
  prefersReducedMotion?: boolean;
  search?: string;
}

export interface DeyIntroTimelineState {
  phase: 'standoff' | 'breakthrough' | 'resolve' | 'exit';
  /** 0 -> 1 overall progress across the ~2.9s animation */
  progress: number;
  /** 0 -> 1 exit fade progress */
  exitProgress: number;
  /** Tehran Alborz skyline pan & scale */
  backdropShiftX: number;
  backdropScale: number;
  /** Warm amber/ivory dawn glow intensity behind the crowd */
  dawnIntensity: number;
  /** Cold crimson tension glow on right behind armed silhouettes */
  crimsonTension: number;
  /** Unarmed free Iranians marching left -> right (in %) */
  crowdShiftX: number;
  crowdShiftY: number;
  crowdOpacity: number;
  crowdScale: number;
  /** Armed oppression silhouettes sliding in then recoiling/fading right (in %) */
  armedShiftX: number;
  armedOpacity: number;
  /** Tension sightlines stretching from rifles leftward before snapping (0 -> 1) */
  sightlineOpacity: number;
  sightlineScaleX: number;
  /** Censorship bars & crimson line fracture progress (0 intact -> 1 shattered) */
  fractureProgress: number;
  /** Specular diagonal light wave bursting across the standoff */
  flashIntensity: number;
  lightSweepX: number;
  /** 2.5D relief tizi emblem medallion (no text) */
  emblemOpacity: number;
  emblemScale: number;
  emblemOffsetY: number;
  /** Overall overlay opacity during exit crossfade */
  overlayOpacity: number;
}

export const INTRO_HOLD_MS = 2900;
export const INTRO_EXIT_MS = 480;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

export function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

export function dampValue(
  current: number,
  target: number,
  lambda: number,
  deltaSec: number
): number {
  const dt = Math.max(0, Math.min(0.1, deltaSec));
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function shouldSkipIntro(params: IntroSkipParams): boolean {
  if (params.reducedMotionPref) return true;
  if (params.prefersReducedMotion) return true;
  if (params.search) {
    try {
      const qs = new URLSearchParams(params.search);
      const autostart = qs.get('autostart');
      const skipIntro = qs.get('skipIntro');
      if (autostart === '1' || autostart === 'true' || skipIntro === '1') {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Pure deterministic wordless timeline (~2.9s):
 * - standoff (0.00 -> 1.00s): unarmed free Iranians enter left facing crimson-lit rifles right
 * - breakthrough (1.00 -> 2.05s): dawn wave snaps the sightlines, armed line recoils & fades
 * - resolve (2.05 -> 2.90s): crowd advances under rising amber dawn & tizi emblem mark
 */
export function getDeyIntroTimeline(
  elapsedSec: number,
  isExiting = false,
  exitElapsedSec = 0
): DeyIntroTimelineState {
  const t = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
  const holdSec = INTRO_HOLD_MS / 1000;
  const progress = clamp01(t / holdSec);
  const exitProgress = isExiting ? clamp01(exitElapsedSec / (INTRO_EXIT_MS / 1000)) : 0;
  const exitEase = easeInOutCubic(exitProgress);

  // Background Tehran skyline gently pans leftward with steady depth
  const bgEase = easeOutCubic(t / holdSec);
  const backdropShiftX = 2.0 - bgEase * 4.0;
  const backdropScale = 1.13 - bgEase * 0.05;

  // Phase timings
  const crowdEnter = easeOutExpo(t / 0.85);
  const crowdSurge = easeInOutCubic((t - 0.95) / 1.45);
  const crowdShiftX = -11 + crowdEnter * 9 + crowdSurge * 12;
  const crowdShiftY = (1 - crowdEnter) * 14;
  const crowdOpacity = clamp01(0.35 + easeOutCubic(t / 0.35) * 0.65);
  const crowdScale = 1.02 + bgEase * 0.04;

  // Armed line enters from right, holds menacingly, then recoils & dissolves
  const armedEnter = easeOutExpo(t / 0.65);
  const armedRecoil = easeInCubic((t - 1.15) / 0.95);
  const armedShiftX = (1 - armedEnter) * 16 + armedRecoil * 22;
  const armedOpacity = clamp01(
    (0.25 + armedEnter * 0.75) * (1 - easeInOutCubic((t - 1.15) / 0.85))
  );

  // Crimson targeting lines stretch from rifle barrels during standoff, then snap
  const lineIn = easeOutCubic((t - 0.25) / 0.45);
  const lineSnap = easeInOutCubic((t - 1.02) / 0.26);
  const sightlineOpacity = clamp01(lineIn * (1 - lineSnap) * 0.82);
  const sightlineScaleX = 0.2 + 0.8 * lineIn;

  // Crimson ambiance gives way to warm dawn light
  const crimsonTension = clamp01(armedEnter * (1 - easeInOutCubic((t - 1.0) / 0.95)));
  const dawnIntensity = clamp01(0.18 + easeOutCubic((t - 0.88) / 1.4) * 0.82);

  // Fracture / shatter across censorship bars and standoff tension
  const fractureProgress = easeInOutCubic((t - 0.92) / 1.05);

  // Brief ivory-amber shockwave beam sweeping left -> right right as the crowd breaks through
  const flashWave = clamp01(1 - Math.abs(t - 1.18) / 0.45);
  const flashIntensity = flashWave * flashWave * 0.62;
  const lightSweepX = -0.9 + easeInOutCubic((t - 0.55) / 1.75) * 2.4;

  // Emblem mark ONLY (no text) rises gently after the line breaks
  const emblemIn = easeOutCubic((t - 1.82) / 0.62);
  const emblemOpacity = clamp01(emblemIn * (1 - exitEase * 1.15));
  const emblemScale = 0.88 + 0.12 * easeOutExpo((t - 1.82) / 0.68) + exitEase * 0.04;
  const emblemOffsetY = (1 - emblemIn) * 14 - exitEase * 8;

  const overlayOpacity = clamp01(1 - exitEase);

  const phase: DeyIntroTimelineState['phase'] = isExiting
    ? 'exit'
    : t < 1.0
    ? 'standoff'
    : t < 2.05
    ? 'breakthrough'
    : 'resolve';

  return {
    phase,
    progress,
    exitProgress,
    backdropShiftX,
    backdropScale,
    dawnIntensity,
    crimsonTension,
    crowdShiftX,
    crowdShiftY,
    crowdOpacity,
    crowdScale,
    armedShiftX,
    armedOpacity,
    sightlineOpacity,
    sightlineScaleX,
    fractureProgress,
    flashIntensity,
    lightSweepX,
    emblemOpacity,
    emblemScale,
    emblemOffsetY,
    overlayOpacity,
  };
}
