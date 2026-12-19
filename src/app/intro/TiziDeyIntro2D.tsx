import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import tehranBackdropUrl from '../../assets/images/dey_tehran_horizon_backdrop_1797698670278.jpg';
import freeIraniansUrl from '../../assets/images/free_iranians_bareheaded_march_1797699186363.jpg';
import armedOppressionUrl from '../../assets/images/armed_oppression_silhouettes_right_1797699187268.jpg';
import { dampValue, getDeyIntroTimeline } from './tiziIntroMath';

export interface TiziDeyIntro2DProps {
  exiting: boolean;
  onSkip: () => void;
  onReady?: () => void;
}

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  hue: 'gold' | 'crimson' | 'ivory';
}

interface StaticShard {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: number;
  rotSpeed: number;
  alpha: number;
}

const TIZI_LOGO_SRC = '/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg';

const BLACKOUT_BARS = [
  { top: '31%', height: '2px', width: '76%', left: '12%', side: -1, delay: 0 },
  { top: '39%', height: '5px', width: '90%', left: '5%', side: 1, delay: 0.05 },
  { top: '48%', height: '2px', width: '68%', left: '16%', side: -1, delay: 0.08 },
  { top: '57%', height: '7px', width: '84%', left: '8%', side: 1, delay: 0.03 },
  { top: '65%', height: '2px', width: '72%', left: '14%', side: -1, delay: 0.1 },
];

export function TiziDeyIntro2D({ exiting, onSkip, onReady }: TiziDeyIntro2DProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const crimsonGlowRef = useRef<HTMLDivElement | null>(null);
  const dawnRef = useRef<HTMLDivElement | null>(null);
  const crowdRef = useRef<HTMLDivElement | null>(null);
  const armedRef = useRef<HTMLDivElement | null>(null);
  const sightlineTopRef = useRef<HTMLDivElement | null>(null);
  const sightlineBottomRef = useRef<HTMLDivElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);
  const beamRef = useRef<HTMLDivElement | null>(null);
  const emblemRef = useRef<HTMLDivElement | null>(null);
  const emblemSheenRef = useRef<HTMLDivElement | null>(null);
  const barRefs = useRef<Array<HTMLDivElement | null>>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const exitingRef = useRef(exiting);
  const exitStartRef = useRef<number | null>(null);
  const onSkipRef = useRef(onSkip);
  const onReadyRef = useRef(onReady);

  onSkipRef.current = onSkip;
  onReadyRef.current = onReady;

  useEffect(() => {
    exitingRef.current = exiting;
    if (exiting && exitStartRef.current === null) {
      exitStartRef.current = performance.now();
    }
  }, [exiting]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSkipRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);

    const resizeCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      if (!canvas) return;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Deterministic lightweight embers (gold/ivory from the people, crimson from the tension right)
    let seed = 18192026;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const embers: EmberParticle[] = Array.from({ length: 48 }, (_, idx) => {
      const fromRight = idx % 4 === 0;
      return {
        x: fromRight ? width * (0.62 + rand() * 0.36) : width * (0.04 + rand() * 0.72),
        y: height * (0.44 + rand() * 0.54),
        vx: (rand() - 0.32) * 30,
        vy: -(28 + rand() * 54),
        size: 1.2 + rand() * 2.4,
        alpha: 0.25 + rand() * 0.58,
        hue: fromRight ? 'crimson' : idx % 3 === 0 ? 'ivory' : 'gold',
      };
    });

    const shards: StaticShard[] = Array.from({ length: 20 }, () => ({
      x: width * (0.28 + rand() * 0.54),
      y: height * (0.34 + rand() * 0.38),
      w: 16 + rand() * 52,
      h: 1.8 + rand() * 3.4,
      dir: rand() > 0.3 ? 1 : -1,
      rotSpeed: (rand() - 0.5) * 1.9,
      alpha: 0.32 + rand() * 0.45,
    }));

    // Smooth lightweight pointer parallax
    let targetPx = 0;
    let targetPy = 0;
    let smoothPx = 0;
    let smoothPy = 0;
    const handlePointerMove = (e: PointerEvent) => {
      targetPx = (e.clientX / Math.max(1, width) - 0.5) * 2;
      targetPy = (e.clientY / Math.max(1, height) - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let disposed = false;
    let rafId = 0;
    const startTime = performance.now();
    let lastTime = startTime;

    const renderFrame = (now: number) => {
      if (disposed) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const elapsedSec = (now - startTime) / 1000;
      const exitElapsedSec =
        exitingRef.current && exitStartRef.current !== null
          ? (now - exitStartRef.current) / 1000
          : 0;

      const s = getDeyIntroTimeline(elapsedSec, exitingRef.current, exitElapsedSec);

      smoothPx = dampValue(smoothPx, targetPx, 6, dt);
      smoothPy = dampValue(smoothPy, targetPy, 6, dt);

      // Plane 0: Distant Tehran & Alborz skyline
      if (backdropRef.current) {
        const tx = s.backdropShiftX - smoothPx * 1.0;
        const ty = -smoothPy * 7;
        backdropRef.current.style.transform = `translate3d(${tx.toFixed(2)}%, ${ty.toFixed(
          2
        )}px, 0) scale(${s.backdropScale.toFixed(4)})`;
      }

      // Plane 1a: Cold crimson threat glow on the right during standoff
      if (crimsonGlowRef.current) {
        crimsonGlowRef.current.style.opacity = s.crimsonTension.toFixed(3);
      }

      // Plane 1b: Seamless warm amber-ivory dawn breaking from the left/center
      if (dawnRef.current) {
        dawnRef.current.style.opacity = s.dawnIntensity.toFixed(3);
        dawnRef.current.style.transform = `translate3d(${(smoothPx * -10).toFixed(
          1
        )}px, 0, 0) scale(${(0.94 + s.dawnIntensity * 0.22).toFixed(3)})`;
      }

      // Plane 2: Cracked blackout interference bars
      for (let i = 0; i < BLACKOUT_BARS.length; i += 1) {
        const barEl = barRefs.current[i];
        const cfg = BLACKOUT_BARS[i];
        if (!barEl) continue;
        const localFrac = Math.max(
          0,
          Math.min(1, (s.fractureProgress - cfg.delay) / (1 - cfg.delay))
        );
        const slideX = cfg.side * localFrac * 44;
        const tilt = cfg.side * localFrac * 2.4;
        const opacity = Math.max(0, 1 - localFrac * 1.45) * (0.35 + 0.22 * (i % 2));
        barEl.style.opacity = opacity.toFixed(3);
        barEl.style.transform = `translate3d(${slideX.toFixed(2)}%, 0, 0) rotate(${tilt.toFixed(
          2
        )}deg) scaleX(${(1 - localFrac * 0.6).toFixed(3)})`;
      }

      // Plane 3a: Unarmed bare-headed Iranians marching left -> right
      if (crowdRef.current) {
        const cx = s.crowdShiftX + smoothPx * 1.4;
        const cy = s.crowdShiftY + smoothPy * 5;
        crowdRef.current.style.opacity = s.crowdOpacity.toFixed(3);
        crowdRef.current.style.transform = `translate3d(${cx.toFixed(2)}%, ${cy.toFixed(
          2
        )}px, 0) scale(${s.crowdScale.toFixed(4)})`;
      }

      // Plane 3b: Armed oppression silhouettes on far right pointing left -> recoiling/fading
      if (armedRef.current) {
        const ax = s.armedShiftX - smoothPx * 1.2;
        armedRef.current.style.opacity = s.armedOpacity.toFixed(3);
        armedRef.current.style.transform = `translate3d(${ax.toFixed(2)}%, ${(
          smoothPy * 4
        ).toFixed(2)}px, 0) scale(${(1.0 + s.fractureProgress * 0.05).toFixed(4)})`;
      }

      // Tense horizontal crimson sightlines originating from the rifle barrels leftward
      const setLine = (el: HTMLDivElement | null, extraScale: number) => {
        if (!el) return;
        el.style.opacity = s.sightlineOpacity.toFixed(3);
        el.style.transform = `scaleX(${(s.sightlineScaleX * extraScale).toFixed(3)})`;
      };
      setLine(sightlineTopRef.current, 1.0);
      setLine(sightlineBottomRef.current, 0.92);

      // Brief golden-ivory breakthrough pulse right when the lines shatter
      if (flashRef.current) {
        flashRef.current.style.opacity = s.flashIntensity.toFixed(3);
      }

      // Sweeping diagonal beam of dawn light
      if (beamRef.current) {
        const beamPct = s.lightSweepX * 100;
        beamRef.current.style.transform = `translate3d(${beamPct.toFixed(1)}%, 0, 0) skewX(-24deg)`;
        beamRef.current.style.opacity = (
          Math.sin(Math.max(0, Math.min(1, (elapsedSec - 0.55) / 1.75)) * Math.PI) * 0.36
        ).toFixed(3);
      }

      // Wordless 2.5D relief tizi emblem resolve
      if (emblemRef.current) {
        emblemRef.current.style.opacity = s.emblemOpacity.toFixed(3);
        emblemRef.current.style.transform = `translate3d(-50%, ${s.emblemOffsetY.toFixed(
          2
        )}px, 0) scale(${s.emblemScale.toFixed(4)})`;
      }
      if (emblemSheenRef.current) {
        const sheenT = Math.max(0, Math.min(1, (elapsedSec - 1.92) / 0.78));
        emblemSheenRef.current.style.transform = `translate3d(${(-130 + sheenT * 260).toFixed(
          1
        )}%, 0, 0) skewX(-22deg)`;
      }

      if (overlayRef.current) {
        overlayRef.current.style.opacity = s.overlayOpacity.toFixed(3);
      }

      // Ultra-lightweight 2D Canvas particles + shattering shards
      if (ctx) {
        ctx.clearRect(0, 0, width, height);

        for (let i = 0; i < embers.length; i += 1) {
          const p = embers[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y < height * 0.08 || p.x > width + 24 || p.x < -24) {
            p.x = rand() * width;
            p.y = height * (0.72 + rand() * 0.28);
          }
          const fadeTop = Math.max(0, Math.min(1, (p.y - height * 0.08) / (height * 0.26)));
          const a = p.alpha * fadeTop;
          if (p.hue === 'crimson') {
            ctx.fillStyle = `rgba(220, 68, 72, ${(a * (0.25 + 0.75 * s.crimsonTension)).toFixed(
              3
            )})`;
          } else if (p.hue === 'ivory') {
            ctx.fillStyle = `rgba(244, 240, 232, ${(a * (0.35 + 0.65 * s.dawnIntensity)).toFixed(
              3
            )})`;
          } else {
            ctx.fillStyle = `rgba(255, 210, 142, ${(a * (0.4 + 0.6 * s.dawnIntensity)).toFixed(
              3
            )})`;
          }
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }

        if (s.fractureProgress > 0.02 && s.fractureProgress < 0.98) {
          const shardFade = Math.sin(s.fractureProgress * Math.PI);
          for (let i = 0; i < shards.length; i += 1) {
            const sh = shards[i];
            const dx = sh.dir * s.fractureProgress * width * 0.28;
            const dy = -s.fractureProgress * 36;
            ctx.save();
            ctx.translate(sh.x + dx, sh.y + dy);
            ctx.rotate(sh.rotSpeed * s.fractureProgress * 0.35);
            ctx.fillStyle =
              i % 3 === 0
                ? `rgba(224, 68, 72, ${(sh.alpha * shardFade * 0.78).toFixed(3)})`
                : `rgba(250, 224, 182, ${(sh.alpha * shardFade * 0.45).toFixed(3)})`;
            ctx.fillRect(-sh.w / 2, -sh.h / 2, sh.w, sh.h);
            ctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    renderFrame(startTime);
    if (onReadyRef.current) onReadyRef.current();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  return (
    <div
      ref={overlayRef}
      data-testid="tizi-intro-overlay"
      data-state={exiting ? 'exiting' : 'playing'}
      onClick={() => onSkipRef.current()}
      role="presentation"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: '#05060A',
        overflow: 'hidden',
        cursor: 'pointer',
        userSelect: 'none',
        pointerEvents: exiting ? 'none' : 'auto',
      }}
    >
      <style>{`
        .tizi-dey-crowd-layer {
          width: 78%;
          left: -4%;
          height: clamp(46vh, 68vh, 720px);
        }
        .tizi-dey-armed-layer {
          width: 56%;
          right: -2%;
          height: clamp(44vh, 66vh, 700px);
        }
        .tizi-dey-sightline {
          right: 22%;
          left: 16%;
        }
        @media (max-width: 720px) {
          .tizi-dey-crowd-layer {
            width: 118%;
            left: -24%;
            height: 46vh;
          }
          .tizi-dey-armed-layer {
            width: 92%;
            right: -12%;
            height: 44vh;
          }
          .tizi-dey-sightline {
            right: 24%;
            left: 4%;
          }
        }
      `}</style>

      {/* Plane 0: Distant Tehran & Alborz Winter Night Skyline */}
      <div
        ref={backdropRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '-4%',
          width: '108%',
          height: '108%',
          willChange: 'transform',
          transform: 'translate3d(2%, 0, 0) scale(1.13)',
        }}
      >
        <img
          src={tehranBackdropUrl}
          alt=""
          referrerPolicy="no-referrer"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: '50% 62%',
            display: 'block',
            filter: 'brightness(0.76) contrast(1.12)',
          }}
        />
      </div>

      {/* Atmospheric Depth Scrim */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(4,5,9,0.86) 0%, rgba(5,6,11,0.34) 42%, rgba(5,6,11,0.22) 60%, rgba(4,5,8,0.92) 92%, rgba(4,5,8,1) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Plane 1a: Cold Crimson Oppression Glow on Right */}
      <div
        ref={crimsonGlowRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 52% 46% at 88% 68%, rgba(208, 42, 46, 0.34) 0%, rgba(128, 22, 28, 0.14) 48%, rgba(5,6,10,0) 78%)',
          pointerEvents: 'none',
          willChange: 'opacity',
        }}
      />

      {/* Plane 1b: Seamless Warm Amber-Ivory Dawn Bloom Expanding From Left/Center */}
      <div
        ref={dawnRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 72% 40% at 44% 68%, rgba(255, 200, 128, 0.34) 0%, rgba(154, 124, 232, 0.12) 48%, rgba(5,6,10,0) 78%)',
          pointerEvents: 'none',
          willChange: 'transform, opacity',
        }}
      />

      {/* Plane 2: Cracked Blackout Scanlines */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          overflow: 'hidden',
        }}
      >
        {BLACKOUT_BARS.map((bar, idx) => (
          <div
            key={bar.top}
            ref={(el) => {
              barRefs.current[idx] = el;
            }}
            style={{
              position: 'absolute',
              top: bar.top,
              left: bar.left,
              width: bar.width,
              height: bar.height,
              background:
                idx % 2 === 0
                  ? 'linear-gradient(90deg, rgba(220,224,236,0) 0%, rgba(212,216,232,0.42) 38%, rgba(218,62,66,0.52) 72%, rgba(218,62,66,0) 100%)'
                  : 'linear-gradient(90deg, rgba(8,10,16,0) 0%, rgba(8,10,16,0.86) 20%, rgba(28,32,48,0.78) 80%, rgba(8,10,16,0) 100%)',
              willChange: 'transform, opacity',
            }}
          />
        ))}
      </div>

      {/* Horizontal Crimson Targeting Lines Aimed Left From Rifles */}
      <div
        ref={sightlineTopRef}
        className="tizi-dey-sightline"
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: 'clamp(22vh, 36.5vh, 360px)',
          height: '2px',
          transformOrigin: 'right center',
          background:
            'linear-gradient(270deg, rgba(235,62,66,0.92) 0%, rgba(235,62,66,0.45) 55%, rgba(235,62,66,0) 100%)',
          boxShadow: '0 0 12px rgba(235, 62, 66, 0.65)',
          pointerEvents: 'none',
          willChange: 'transform, opacity',
          opacity: 0,
        }}
      />
      <div
        ref={sightlineBottomRef}
        className="tizi-dey-sightline"
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: 'clamp(20vh, 33.2vh, 326px)',
          height: '1.5px',
          transformOrigin: 'right center',
          background:
            'linear-gradient(270deg, rgba(235,62,66,0.78) 0%, rgba(235,62,66,0.34) 60%, rgba(235,62,66,0) 100%)',
          boxShadow: '0 0 10px rgba(235, 62, 66, 0.45)',
          pointerEvents: 'none',
          willChange: 'transform, opacity',
          opacity: 0,
        }}
      />

      {/* Plane 3a: Unarmed Free Iranians (Bareheaded Women, Fathers, Sons) Marching Left -> Right */}
      <div
        ref={crowdRef}
        className="tizi-dey-crowd-layer"
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: 0,
          pointerEvents: 'none',
          willChange: 'transform, opacity',
          mixBlendMode: 'lighten',
          WebkitMaskImage:
            'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 72%, rgba(0,0,0,0) 99%)',
          maskImage:
            'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 72%, rgba(0,0,0,0) 99%)',
        }}
      >
        <img
          src={freeIraniansUrl}
          alt=""
          referrerPolicy="no-referrer"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'left bottom',
            display: 'block',
            filter: 'contrast(1.18) brightness(1.08)',
          }}
        />
      </div>

      {/* Plane 3b: Armed Oppression Silhouettes Facing Left From Right Edge */}
      <div
        ref={armedRef}
        className="tizi-dey-armed-layer"
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: 0,
          pointerEvents: 'none',
          willChange: 'transform, opacity',
          mixBlendMode: 'lighten',
          WebkitMaskImage:
            'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 76%, rgba(0,0,0,0) 99%)',
          maskImage:
            'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 76%, rgba(0,0,0,0) 99%)',
        }}
      >
        <img
          src={armedOppressionUrl}
          alt=""
          referrerPolicy="no-referrer"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'right bottom',
            display: 'block',
            filter: 'contrast(1.22) brightness(1.08)',
          }}
        />
      </div>

      {/* Breakthrough Dawn Flash */}
      <div
        ref={flashRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 64% 52% at 52% 58%, rgba(255, 224, 174, 0.72) 0%, rgba(164, 146, 255, 0.24) 45%, rgba(5,6,10,0) 76%)',
          pointerEvents: 'none',
          willChange: 'opacity',
          opacity: 0,
        }}
      />

      {/* Sweeping Diagonal Beam */}
      <div
        ref={beamRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '-10%',
          bottom: '-10%',
          left: 0,
          width: '32%',
          background:
            'linear-gradient(90deg, rgba(255,220,170,0) 0%, rgba(255,226,184,0.24) 50%, rgba(255,220,170,0) 100%)',
          pointerEvents: 'none',
          willChange: 'transform, opacity',
        }}
      />

      {/* Lightweight 2D Canvas Embers & Fracture Shards */}
      <canvas
        ref={canvasRef}
        data-testid="tizi-intro-2d-canvas"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      />

      {/* Grounded Bottom Rim Scrim */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: '10%',
          background: 'linear-gradient(to top, rgba(4,5,8,0.92) 0%, rgba(4,5,8,0) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Wordless 2.5D Relief tizi Emblem Mark */}
      <div
        ref={emblemRef}
        style={{
          position: 'absolute',
          left: '50%',
          top: 'clamp(14vh, 19vh, 24vh)',
          transform: 'translate3d(-50%, 14px, 0) scale(0.88)',
          opacity: 0,
          pointerEvents: 'none',
          zIndex: 7,
        }}
      >
        <div
          style={{
            position: 'relative',
            width: 'clamp(82px, 10.5vw, 108px)',
            height: 'clamp(82px, 10.5vw, 108px)',
            borderRadius: '50%',
            overflow: 'hidden',
            border: '1.5px solid rgba(232, 226, 246, 0.36)',
            boxShadow:
              '0 22px 48px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(135, 116, 225, 0.25), 0 10px 30px rgba(255, 198, 128, 0.16), inset 0 2px 6px rgba(255, 255, 255, 0.28)',
            backgroundColor: '#0E1016',
          }}
        >
          <img
            src={TIZI_LOGO_SRC}
            alt="tizi"
            referrerPolicy="no-referrer"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
          <div
            ref={emblemSheenRef}
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              width: '56%',
              background:
                'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.44) 50%, rgba(255,255,255,0) 100%)',
              transform: 'translate3d(-130%, 0, 0) skewX(-22deg)',
              pointerEvents: 'none',
            }}
          />
        </div>
      </div>

      {/* Minimal Icon-Only Skip Affordance (zero text on screen) */}
      <button
        type="button"
        data-testid="tizi-intro-skip"
        aria-label="Skip intro"
        onClick={(e) => {
          e.stopPropagation();
          onSkipRef.current();
        }}
        style={{
          position: 'absolute',
          top: 'clamp(16px, 2.5vh, 26px)',
          right: 'clamp(16px, 2.5vw, 28px)',
          zIndex: 8,
          width: 36,
          height: 36,
          borderRadius: '50%',
          background: 'rgba(10, 12, 18, 0.42)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          color: 'rgba(236, 232, 226, 0.78)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
        }}
      >
        <X size={16} />
      </button>
    </div>
  );
}
