import React from 'react';
import type { ChapterId } from '../types';
import { GrowingPlantSvg, OrigamiCraneSvg } from './OurSkyMotifs';

export interface ChapterTransitState {
  id: number;
  to: ChapterId;
  phase: 'out' | 'in';
}

interface ChapterTransitionOverlayProps {
  transit: ChapterTransitState | null;
}

const CHAPTER_META: Record<
  ChapterId,
  { numeral: string; eyebrow: string; subtitle: string; accent: string; secondary: string }
> = {
  wrapped: {
    numeral: '2',
    eyebrow: 'CHAPTER 2 · 2026 OBSERVATORY',
    subtitle: 'Every night of 2026 mapped in starlight',
    accent: '#f0c169',
    secondary: '#dd8291',
  },
  highlights: {
    numeral: '0',
    eyebrow: 'CHAPTER 0 · DARKROOM ARCHIVE',
    subtitle: '35mm frames & favorite moments',
    accent: '#dd8291',
    secondary: '#f0c169',
  },
  bucketlist: {
    numeral: '2',
    eyebrow: 'CHAPTER 2 · 2027 GARDEN',
    subtitle: 'Shared wishes & plans to grow together',
    accent: '#f0c169',
    secondary: '#dd8291',
  },
  letter: {
    numeral: '7',
    eyebrow: 'CHAPTER 7 · SONG & LETTER',
    subtitle: 'Press play, unseal the letter & make a wish',
    accent: '#dd8291',
    secondary: '#f0c169',
  },
  hub: {
    numeral: '2 · 0 · 2 · 7',
    eyebrow: 'OUR SKY · FOUR CHAPTERS',
    subtitle: 'Returning to all four doors',
    accent: '#f5f2fb',
    secondary: '#f0c169',
  },
};

const ASTROLABE_TICKS = Array.from({ length: 36 }, (_, i) => i * 10);
const SPROCKET_SLOTS = Array.from({ length: 12 }, (_, i) => i);

/**
 * Architectural observatory optical veil synchronized with SkyCanvas's 860ms
 * celestial telescope slew. Translucent aperture keeps the live 332-star
 * velocity streaks luminous behind bespoke chapter instrumentation.
 */
export const ChapterTransitionOverlay: React.FC<ChapterTransitionOverlayProps> = ({ transit }) => {
  if (!transit) return null;

  const meta = CHAPTER_META[transit.to];

  return (
    <div
      key={transit.id}
      data-testid="chapter-transit-overlay"
      data-transit-to={transit.to}
      aria-hidden="true"
      className="fixed inset-0 z-40 pointer-events-none overflow-hidden select-none"
    >
      {/* Translucent cosmos veil with crystal-clear central aperture so gathered stars & comet trails shine brilliantly */}
      <div
        className="transit-veil absolute inset-0"
        style={{
          background:
            transit.to === 'highlights'
              ? 'radial-gradient(ellipse 74% 52% at 50% 50%, rgba(8, 6, 20, 0.22) 0%, rgba(5, 4, 13, 0.72) 100%)'
              : 'radial-gradient(circle at 50% 50%, rgba(12, 9, 30, 0.24) 0%, rgba(5, 4, 13, 0.68) 78%)',
        }}
      />

      {/* ---------- CHAPTER 2 (WRAPPED): Rotating Astrolabe Iris ---------- */}
      {transit.to === 'wrapped' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <svg
            viewBox="0 0 420 420"
            className="transit-astrolabe-outer w-[min(86vw,450px)] h-[min(86vw,450px)]"
            fill="none"
          >
            <circle
              cx="210"
              cy="210"
              r="186"
              stroke="rgba(240, 193, 105, 0.46)"
              strokeWidth="1.1"
            />
            <circle
              cx="210"
              cy="210"
              r="164"
              stroke="rgba(245, 242, 251, 0.22)"
              strokeWidth="0.85"
              strokeDasharray="3 7"
            />
            {ASTROLABE_TICKS.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const major = deg % 90 === 0;
              const mid = deg % 30 === 0;
              const r1 = major ? 170 : mid ? 176 : 181;
              const r2 = 186;
              return (
                <line
                  key={deg}
                  x1={210 + Math.cos(rad) * r1}
                  y1={210 + Math.sin(rad) * r1}
                  x2={210 + Math.cos(rad) * r2}
                  y2={210 + Math.sin(rad) * r2}
                  stroke={major ? '#f0c169' : 'rgba(245, 242, 251, 0.44)'}
                  strokeWidth={major ? 1.5 : 0.9}
                />
              );
            })}
            {/* Cardinal optical crosshairs */}
            <line x1="210" y1="6" x2="210" y2="38" stroke="rgba(240, 193, 105, 0.72)" strokeWidth="1.1" />
            <line x1="210" y1="382" x2="210" y2="414" stroke="rgba(240, 193, 105, 0.72)" strokeWidth="1.1" />
            <line x1="6" y1="210" x2="38" y2="210" stroke="rgba(221, 130, 145, 0.72)" strokeWidth="1.1" />
            <line x1="382" y1="210" x2="414" y2="210" stroke="rgba(221, 130, 145, 0.72)" strokeWidth="1.1" />
          </svg>

          <svg
            viewBox="0 0 320 320"
            className="transit-astrolabe-inner absolute w-[min(64vw,330px)] h-[min(64vw,330px)]"
            fill="none"
          >
            <circle
              cx="160"
              cy="160"
              r="112"
              stroke="rgba(221, 130, 145, 0.54)"
              strokeWidth="1.05"
              strokeDasharray="64 20 12 20"
            />
            <circle
              cx="160"
              cy="160"
              r="78"
              stroke="rgba(245, 242, 251, 0.24)"
              strokeWidth="0.85"
            />
            <circle cx="160" cy="48" r="2.8" fill="#f0c169" />
            <circle cx="272" cy="160" r="2.4" fill="#dd8291" />
          </svg>
        </div>
      )}

      {/* ---------- CHAPTER 0 (HIGHLIGHTS): 35mm Darkroom Mechanical Shutter ---------- */}
      {transit.to === 'highlights' && (
        <>
          <div
            className="transit-shutter-top absolute inset-x-0 top-0 h-[29vh] border-b border-[#dd8291]/40 flex flex-col justify-end"
            style={{
              background:
                'linear-gradient(180deg, rgba(5, 4, 13, 0.97) 0%, rgba(13, 9, 28, 0.94) 100%)',
              boxShadow: '0 8px 28px rgba(221, 130, 145, 0.08)',
            }}
          >
            <div className="flex items-center justify-between px-4 sm:px-10 pb-2 text-[#f0c169]/65 font-mono-meta text-[9px] tracking-[0.26em]">
              <span>26A</span>
              <span className="hidden sm:inline">OUR SKY · FILM ARCHIVE</span>
              <span>27A</span>
            </div>
            <div className="flex items-center justify-between px-4 sm:px-10 pb-3.5">
              {SPROCKET_SLOTS.map((i) => (
                <span
                  key={i}
                  className="w-3.5 sm:w-4 h-2.5 rounded-[2px] border border-[#f5f2fb]/45 bg-[#05040d]"
                />
              ))}
            </div>
          </div>

          <div
            className="transit-shutter-bottom absolute inset-x-0 bottom-0 h-[29vh] border-t border-[#f0c169]/40 flex flex-col justify-start"
            style={{
              background:
                'linear-gradient(0deg, rgba(5, 4, 13, 0.97) 0%, rgba(13, 9, 28, 0.94) 100%)',
              boxShadow: '0 -8px 28px rgba(240, 193, 105, 0.08)',
            }}
          >
            <div className="flex items-center justify-between px-4 sm:px-10 pt-3.5">
              {SPROCKET_SLOTS.map((i) => (
                <span
                  key={i}
                  className="w-3.5 sm:w-4 h-2.5 rounded-[2px] border border-[#f5f2fb]/45 bg-[#05040d]"
                />
              ))}
            </div>
            <div className="flex items-center justify-between px-4 sm:px-10 pt-2 text-[#dd8291]/65 font-mono-meta text-[9px] tracking-[0.26em]">
              <span>ISO 400</span>
              <span className="hidden sm:inline">35MM · CONTACT SHEET</span>
              <span>EXP 01–06</span>
            </div>
          </div>

          {/* 35mm focal frame & safelight hairline */}
          <div className="transit-shutter-line absolute inset-x-6 sm:inset-x-16 top-1/2 -translate-y-1/2 h-px bg-gradient-to-r from-transparent via-[#dd8291]/55 to-transparent" />
          <div className="transit-shutter-line absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(82vw,480px)] h-[28vh] rounded-sm border border-[#f5f2fb]/20">
            <span className="absolute -top-px -left-px w-3.5 h-3.5 border-t-2 border-l-2 border-[#f0c169]/85" />
            <span className="absolute -top-px -right-px w-3.5 h-3.5 border-t-2 border-r-2 border-[#f0c169]/85" />
            <span className="absolute -bottom-px -left-px w-3.5 h-3.5 border-b-2 border-l-2 border-[#dd8291]/85" />
            <span className="absolute -bottom-px -right-px w-3.5 h-3.5 border-b-2 border-r-2 border-[#dd8291]/85" />
            <span className="absolute top-2.5 left-3.5 font-mono-meta text-[9px] tracking-[0.22em] text-[#f0c169]/80">
              35MM · PORTRA 400
            </span>
            <span className="absolute bottom-2.5 right-3.5 font-mono-meta text-[9px] tracking-[0.22em] text-[#dd8291]/80">
              FRAME 2026
            </span>
          </div>
        </>
      )}

      {/* ---------- CHAPTER 2 (BUCKET LIST): Rising Botanical Meridian Arc ---------- */}
      {transit.to === 'bucketlist' && (
        <div className="transit-meridian-rise absolute inset-0 flex flex-col items-center justify-center">
          <svg
            viewBox="0 0 600 340"
            className="w-[min(94vw,640px)] h-auto overflow-visible"
            fill="none"
          >
            <defs>
              <linearGradient id="gardenHorizonGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(240, 193, 105, 0)" />
                <stop offset="32%" stopColor="rgba(240, 193, 105, 0.68)" />
                <stop offset="68%" stopColor="rgba(221, 130, 145, 0.68)" />
                <stop offset="100%" stopColor="rgba(221, 130, 145, 0)" />
              </linearGradient>
            </defs>
            {/* Outer celestial horizon dome */}
            <path
              d="M 40 278 A 260 220 0 0 1 560 278"
              stroke="url(#gardenHorizonGrad)"
              strokeWidth="1.35"
            />
            <path
              d="M 110 278 A 190 160 0 0 1 490 278"
              stroke="rgba(245, 242, 251, 0.22)"
              strokeWidth="0.9"
              strokeDasharray="3 6"
            />
            {/* Baseline soil meridian cleanly beneath the eyebrow */}
            <line
              x1="28"
              y1="278"
              x2="572"
              y2="278"
              stroke="url(#gardenHorizonGrad)"
              strokeWidth="1.15"
            />
            {/* Zenith plumb hairline */}
            <line
              x1="300"
              y1="36"
              x2="300"
              y2="82"
              stroke="rgba(240, 193, 105, 0.58)"
              strokeWidth="1"
            />
            <circle cx="300" cy="58" r="2.8" fill="#f0c169" />
          </svg>

          {/* Exact OurSky full-bloom plant resting cleanly below the eyebrow on the horizon chord */}
          <div className="absolute top-[calc(50%+86px)] flex items-center justify-center opacity-95">
            <GrowingPlantSvg stage={4} color="#f0c169" className="w-10 h-12 drop-shadow-[0_0_12px_rgba(240,193,105,0.4)]" />
          </div>
        </div>
      )}

      {/* ---------- CHAPTER 7 (SONG & LETTER): Vinyl Grooves + Origami Crane Thread ---------- */}
      {transit.to === 'letter' && (
        <div className="absolute inset-0 flex items-center justify-center">
          {/* Concentric acoustic vinyl grooves */}
          <svg
            viewBox="0 0 420 420"
            className="transit-vinyl-groove w-[min(86vw,440px)] h-[min(86vw,440px)]"
            fill="none"
          >
            {[78, 100, 122, 144, 166, 188].map((r, idx) => (
              <circle
                key={r}
                cx="210"
                cy="210"
                r={r}
                stroke={
                  idx % 2 === 0
                    ? 'rgba(221, 130, 145, 0.36)'
                    : 'rgba(245, 242, 251, 0.2)'
                }
                strokeWidth={idx === 5 ? 1.25 : 0.9}
                strokeDasharray={idx === 2 ? '110 24' : undefined}
              />
            ))}
          </svg>

          {/* Diagonal celestial thread arcing cleanly across the vinyl */}
          <svg
            viewBox="0 0 600 320"
            className="absolute w-[min(94vw,640px)] h-auto overflow-visible"
            fill="none"
          >
            <defs>
              <linearGradient id="craneThreadGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(240, 193, 105, 0)" />
                <stop offset="38%" stopColor="rgba(240, 193, 105, 0.85)" />
                <stop offset="72%" stopColor="rgba(221, 130, 145, 0.88)" />
                <stop offset="100%" stopColor="rgba(221, 130, 145, 0)" />
              </linearGradient>
            </defs>
            <path
              d="M 30 250 Q 290 140 570 30"
              stroke="url(#craneThreadGrad)"
              strokeWidth="1.6"
              className="transit-crane-thread"
            />
          </svg>

          {/* Exact OurSky origami crane gliding cleanly across the upper-right diagonal */}
          <div className="transit-crane-glide absolute">
            <OrigamiCraneSvg
              color="#f0c169"
              className="w-14 h-11 drop-shadow-[0_0_16px_rgba(240,193,105,0.65)]"
            />
          </div>
        </div>
      )}

      {/* ---------- HUB (2 · 0 · 2 · 7): Meridian Horizon Return ---------- */}
      {transit.to === 'hub' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="transit-hub-meridian mt-20 w-[min(84vw,540px)] flex items-center gap-4">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#f0c169]/65 to-[#f5f2fb]/40" />
            <span className="text-[#f0c169]/90 text-xs">✦</span>
            <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#dd8291]/65 to-[#f5f2fb]/40" />
          </div>
        </div>
      )}

      {/* ---------- Focal Center Numeral Watermark & Page-Purpose Intro Caption ---------- */}
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <div
          className={`transit-emblem flex flex-col items-center ${
            transit.to === 'bucketlist' ? 'translate-y-2' : 'translate-y-12 sm:translate-y-14'
          }`}
        >
          <span
            className={`font-serif-display italic font-medium leading-none ${
              transit.to === 'hub'
                ? 'text-2xl sm:text-3xl tracking-[0.24em] text-[#f5f2fb]/80'
                : 'text-5xl sm:text-6xl tracking-[-0.03em] opacity-40'
            }`}
            style={{
              color: meta.accent,
              textShadow: `0 0 32px ${meta.accent}44`,
            }}
          >
            {meta.numeral}
          </span>
          <div className="mt-2.5 flex items-center gap-2.5">
            <span
              className="h-px w-7"
              style={{
                background: `linear-gradient(90deg, transparent, ${meta.accent})`,
              }}
            />
            <span className="font-mono-meta text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#f5f2fb]/95 whitespace-nowrap">
              {meta.eyebrow}
            </span>
            <span
              className="h-px w-7"
              style={{
                background: `linear-gradient(270deg, transparent, ${meta.secondary})`,
              }}
            />
          </div>
          <p className="mt-1.5 font-serif-display italic text-sm sm:text-base text-[#f5f2fb]/82 max-w-xs">
            {meta.subtitle}
          </p>
        </div>
      </div>
    </div>
  );
};
