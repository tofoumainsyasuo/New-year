import React, { useMemo, useRef, useState } from 'react';
import { useCapsuleConfig } from '../context/CapsuleConfigContext';
import type { ChapterId, StarEntry } from '../types';
import { computePolarFingerprint, getPlantStageFromProgress } from '../utils/skyMath';
import { GrowingPlantSvg, OrigamiCraneSvg } from './OurSkyMotifs';
import { soundEngine } from '../utils/soundEngine';

interface CapsuleHubProps {
  entries: StarEntry[];
  totalStars: number;
  totalReasons: number;
  totalHabits: number;
  pctA?: number;
  pctB?: number;
  bucketDone: number;
  bucketTotal: number;
  highlightCount: number;
  firstStarLit: boolean;
  onSelectChapter: (chapter: ChapterId) => void;
  onReplaySky?: () => void;
  onForm2027?: () => void;
  onOpenCuratorStudio?: () => void;
}

interface SpotlightState {
  mx: number;
  my: number;
  active: boolean;
}

const DEFAULT_SPOTLIGHT: SpotlightState = { mx: 50, my: 50, active: false };

interface StageTileProps {
  numeral: string;
  label: string;
  subtitle: string;
  ariaLabel: string;
  delayMs: number;
  accentColor: 'gold' | 'rose';
  onClick: () => void;
  children: React.ReactNode;
}

const StageTile: React.FC<StageTileProps> = ({
  numeral,
  label,
  subtitle,
  ariaLabel,
  delayMs,
  accentColor,
  onClick,
  children,
}) => {
  const [spot, setSpot] = useState<SpotlightState>(DEFAULT_SPOTLIGHT);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    setSpot({ mx: px, my: py, active: true });
  };

  const resetSpot = () => setSpot(DEFAULT_SPOTLIGHT);

  const glowRgba =
    accentColor === 'gold' ? 'rgba(240, 193, 105, 0.12)' : 'rgba(221, 130, 145, 0.12)';
  const rimRgba =
    accentColor === 'gold' ? 'rgba(240, 193, 105, 0.58)' : 'rgba(221, 130, 145, 0.58)';

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={() => {
        soundEngine.playChime();
        onClick();
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetSpot}
      onPointerUp={resetSpot}
      className="group interactive-surface relative flex flex-col overflow-hidden rounded-2xl text-left glass-card transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_18px_46px_rgba(5,4,13,0.72)] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#f0c169] cursor-pointer animate-stage-enter"
      style={{ animationDelay: `${delayMs}ms` }}
    >
      {/* Subtle pointer-tracking radial sheen */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: spot.active ? 1 : 0,
          background: `radial-gradient(circle 210px at ${spot.mx}% ${spot.my}%, ${glowRgba}, transparent 72%)`,
        }}
      />

      {/* Precision machined top rim light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1px] transition-opacity duration-300"
        style={{
          opacity: spot.active ? 0.95 : 0.3,
          background: `radial-gradient(circle 130px at ${spot.mx}% 0%, ${rimRgba}, transparent 80%)`,
        }}
      />

      {/* Sculpted oversized translucent serif numeral */}
      <span
        aria-hidden="true"
        className="pointer-events-none select-none absolute -top-2.5 right-3 font-serif-display italic font-semibold text-[5.2rem] sm:text-[6.5rem] leading-none text-[#f5f2fb]/[0.055] transition-colors duration-300 group-hover:text-[#f0c169]/[0.12]"
      >
        {numeral}
      </span>

      {/* Architectural miniature instrument plate */}
      <div className="relative h-32 sm:h-40 w-full overflow-hidden">{children}</div>

      {/* Lower label bar */}
      <div className="relative border-t border-[#f5f2fb]/[0.08] px-4 py-3.5 sm:px-5 sm:py-4 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="font-serif-display italic font-semibold text-base sm:text-lg text-[#f5f2fb] transition-colors duration-200 group-hover:text-[#f0c169] truncate">
            {label}
          </div>
          <div className="mt-0.5 font-mono-meta text-[10px] sm:text-[11px] tracking-[0.06em] text-[#f5f2fb]/48 truncate">
            {subtitle}
          </div>
        </div>
        <span
          aria-hidden="true"
          className="shrink-0 font-serif-display italic text-lg sm:text-xl text-[#f5f2fb]/30 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-[#f0c169]"
        >
          {numeral}
        </span>
      </div>
    </button>
  );
};

export const CapsuleHub: React.FC<CapsuleHubProps> = ({
  entries,
  totalStars,
  totalReasons,
  totalHabits,
  pctA = 50,
  pctB = 50,
  bucketDone,
  bucketTotal,
  highlightCount,
  firstStarLit,
  onSelectChapter,
  onReplaySky,
  onForm2027,
  onOpenCuratorStudio,
}) => {
  const { config } = useCapsuleConfig();
  const tapTimesRef = useRef<number[]>([]);

  const handleFooterTap = () => {
    if (!onOpenCuratorStudio) return;
    const now = Date.now();
    tapTimesRef.current = [...tapTimesRef.current.filter((t) => now - t < 2600), now];
    if (tapTimesRef.current.length >= 5) {
      tapTimesRef.current = [];
      soundEngine.playChime();
      onOpenCuratorStudio();
    }
  };

  const bucketPlantStage = getPlantStageFromProgress(bucketDone, bucketTotal);
  const bucketRatio = bucketTotal > 0 ? Math.min(1, Math.max(0, bucketDone / bucketTotal)) : 0;
  const arcRadius = 42;
  const arcLength = Math.PI * arcRadius;
  const arcOffset = arcLength * (1 - bucketRatio);

  // Real live 2026 Polar Star Fingerprint plotted directly from their actual Firebase stars!
  const miniPolar = useMemo(() => {
    const pts = computePolarFingerprint(entries);
    // Render up to 220 evenly sampled real points for ultra-crisp miniature optics
    if (pts.length <= 220) return pts;
    const step = pts.length / 220;
    return Array.from({ length: 220 }, (_, i) => pts[Math.floor(i * step)]);
  }, [entries]);

  const goldGlowAlpha = (0.05 + (pctA / 100) * 0.08).toFixed(3);
  const roseGlowAlpha = (0.05 + (pctB / 100) * 0.08).toFixed(3);

  const statsParts = [
    `${totalStars} ${totalStars === 1 ? 'star' : 'stars'}`,
    `${totalReasons} ${totalReasons === 1 ? 'reason' : 'reasons'}`,
    `${totalHabits} growing`,
  ];

  return (
    <main
      data-testid="capsule-hub"
      className="relative z-10 mx-auto flex min-h-[100svh] w-full max-w-3xl flex-col justify-between px-4 pt-20 pb-10 sm:px-8 sm:pt-24 sm:pb-12"
    >
      <div>
        {/* Editorial Hero Header */}
        <header className="text-center animate-stage-enter">
          <div className="font-mono-meta text-[11px] uppercase tracking-[0.24em] text-[#f5f2fb]/48">
            a sky for the two of us
          </div>
          <h1 className="mt-3 font-serif-display text-3xl sm:text-5xl font-medium leading-[1.14] tracking-[-0.015em] text-[#f5f2fb]">
            Our Sky, <span className="italic font-semibold text-[#f0c169]">2027</span>.
          </h1>
          <p className="mx-auto mt-3 max-w-[28ch] sm:max-w-md text-sm sm:text-[15px] leading-relaxed text-[#f5f2fb]/58">
            Four doors built out of the year we kept, and everything waiting ahead.
          </p>
          <div
            data-testid="hub-stats-line"
            className="mt-4 font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[#f5f2fb]/48"
          >
            {statsParts.join(' · ')}
          </div>

          {/* Interactive Observatory Triggers: Time-Machine & 2027 Constellation Alignment */}
          {(onReplaySky || onForm2027) && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {onReplaySky && (
                <button
                  type="button"
                  data-testid="hub-replay-btn"
                  onClick={() => {
                    soundEngine.playChime();
                    onReplaySky();
                  }}
                  className="inline-flex min-h-[34px] items-center gap-2 rounded-full border border-[#f5f2fb]/14 bg-[#0b081b]/65 px-3.5 py-1 font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f5f2fb]/72 backdrop-blur-md transition-colors hover:border-[#f0c169]/45 hover:text-[#f0c169] active:scale-[0.985] cursor-pointer"
                >
                  <span aria-hidden="true" className="text-[#f0c169]">
                    &#9678;
                  </span>
                  <span>2026 time-machine</span>
                </button>
              )}
              {onForm2027 && (
                <button
                  type="button"
                  data-testid="hub-form-2027-btn"
                  onClick={() => {
                    onForm2027();
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#f0c169]/28 bg-[#f0c169]/[0.07] px-3.5 py-1 font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f0c169]/90 backdrop-blur-md transition-colors hover:border-[#f0c169]/60 hover:bg-[#f0c169]/14 active:scale-[0.985] cursor-pointer"
                >
                  <span aria-hidden="true">&#10022;</span>
                  <span>Align 2027</span>
                </button>
              )}
            </div>
          )}
        </header>

        {/* Responsive 2x2 Interactive 2-0-2-7 Instrument Plate Grid */}
        <div
          className="mt-7 sm:mt-9 grid grid-cols-2 gap-3.5 sm:gap-5"
          role="navigation"
          aria-label="2027 capsule chapters"
        >
          {/* Tile 2 — 2026 Wrapped (REAL Live Polar Star Fingerprint From Firebase) */}
          <StageTile
            numeral="2"
            label="2026 wrapped"
            subtitle={`${totalStars} stars mapped`}
            ariaLabel="Chapter 2: 2026 wrapped"
            delayMs={60}
            accentColor="gold"
            onClick={() => onSelectChapter('wrapped')}
          >
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{
                background: `radial-gradient(ellipse at 22% 90%, rgba(240,193,105,${goldGlowAlpha}), transparent 62%), radial-gradient(ellipse at 80% 90%, rgba(221,130,145,${roseGlowAlpha}), transparent 62%), linear-gradient(180deg, transparent 58%, rgba(5,4,13,0.45) 100%)`,
              }}
            >
              {/* Actual live Polar Fingerprint of their real 2026 stars */}
              <svg
                className="h-[116px] w-[116px] sm:h-[136px] sm:w-[136px] transition-transform duration-700 ease-out group-hover:rotate-[12deg]"
                viewBox="-56 -56 112 112"
                aria-hidden="true"
              >
                <circle cx="0" cy="0" r="46" fill="none" stroke="rgba(245,242,251,0.10)" strokeWidth="0.65" />
                <circle cx="0" cy="0" r="28" fill="none" stroke="rgba(245,242,251,0.06)" strokeWidth="0.55" />
                <line x1="-50" y1="0" x2="50" y2="0" stroke="rgba(245,242,251,0.05)" strokeWidth="0.5" />
                <line x1="0" y1="-50" x2="0" y2="50" stroke="rgba(245,242,251,0.05)" strokeWidth="0.5" />

                {miniPolar.map((pt) => (
                  <circle
                    key={pt.id}
                    cx={(pt.x * 46).toFixed(1)}
                    cy={(pt.y * 46).toFixed(1)}
                    r={pt.isSpecial ? 1.85 : 0.95}
                    fill={pt.who === 'A' ? '#f0c169' : '#dd8291'}
                    opacity={pt.isSpecial ? 0.95 : 0.72}
                  />
                ))}

                {/* Center core */}
                <circle cx="0" cy="0" r="2.2" fill="#f5f2fb" opacity="0.85" />
              </svg>

              {/* Quiet top-left archive coordinate */}
              <div className="absolute top-3 left-3.5 font-mono-meta text-[10px] tracking-[0.12em] text-[#f0c169]/80">
                {totalStars} &#10022;
              </div>
            </div>
          </StageTile>

          {/* Tile 0 — Highlights (35mm Darkroom Contact Print Stack) */}
          <StageTile
            numeral="0"
            label="highlights"
            subtitle={`${highlightCount} darkroom frames`}
            ariaLabel="Chapter 0: highlights"
            delayMs={120}
            accentColor="rose"
            onClick={() => onSelectChapter('highlights')}
          >
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 45%, rgba(221,130,145,0.09), transparent 68%)',
              }}
            >
              <div className="absolute top-3 left-3.5 font-mono-meta text-[9px] uppercase tracking-[0.16em] text-[#f5f2fb]/34">
                35mm
              </div>
              {/* Restrained architectural contact print stack */}
              <div className="relative h-24 w-28 flex items-center justify-center">
                <div className="absolute h-[78px] w-[62px] rounded-[4px] border border-[#f5f2fb]/14 bg-[#141029]/90 p-1.5 shadow-lg transition-transform duration-300 ease-out -rotate-6 -translate-x-3.5 translate-y-1 group-hover:-rotate-9 group-hover:-translate-x-5">
                  <div className="h-11 w-full rounded-[2px] bg-gradient-to-br from-[#231b42] via-[#15102b] to-[#0c091a]" />
                </div>
                <div className="absolute h-[78px] w-[62px] rounded-[4px] border border-[#f5f2fb]/16 bg-[#171230]/92 p-1.5 shadow-lg transition-transform duration-300 ease-out rotate-6 translate-x-3.5 translate-y-1 group-hover:rotate-9 group-hover:translate-x-5">
                  <div className="h-11 w-full rounded-[2px] bg-gradient-to-br from-[#2c1e3a] via-[#1b122b] to-[#0d0a1a]" />
                </div>
                <div className="relative z-10 h-[84px] w-[68px] rounded-[4px] border border-[#f5f2fb]/28 bg-[#1a1434]/96 p-1.5 shadow-[0_12px_28px_rgba(5,4,13,0.72)] transition-transform duration-300 ease-out group-hover:-translate-y-0.5">
                  <div className="relative flex h-[54px] w-full items-center justify-center overflow-hidden rounded-[2px] bg-gradient-to-b from-[#20193f] via-[#120e29] to-[#090716]">
                    <svg
                      viewBox="0 0 60 48"
                      className="absolute inset-0 h-full w-full"
                      aria-hidden="true"
                    >
                      <circle cx="44" cy="13" r="4.6" fill="#f5f2fb" opacity="0.86" />
                      <circle cx="46.2" cy="11.8" r="4.1" fill="#171232" />
                      <line x1="6" y1="38" x2="54" y2="38" stroke="rgba(245,242,251,0.16)" strokeWidth="0.7" />
                      <circle cx="17" cy="20" r="1" fill="#f0c169" opacity="0.85" />
                      <circle cx="27" cy="26" r="1" fill="#dd8291" opacity="0.85" />
                      <line
                        x1="17"
                        y1="20"
                        x2="27"
                        y2="26"
                        stroke="rgba(245,242,251,0.22)"
                        strokeWidth="0.6"
                      />
                    </svg>
                  </div>
                  <div className="mt-2 flex items-center justify-between px-0.5">
                    <div className="h-[2px] w-7 bg-[#f5f2fb]/26" />
                    <div className="h-[2px] w-2 bg-[#dd8291]/65" />
                  </div>
                </div>
              </div>
            </div>
          </StageTile>

          {/* Tile 2 — Bucket List (Calibrated Botanical Specimen Plate) */}
          <StageTile
            numeral="2"
            label="bucket list"
            subtitle={`${bucketDone} / ${bucketTotal} blooming`}
            ariaLabel="Chapter 2: bucket list"
            delayMs={180}
            accentColor="gold"
            onClick={() => onSelectChapter('bucketlist')}
          >
            <div
              className="absolute inset-0 flex items-end justify-center pb-4"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 80%, rgba(240,193,105,0.09), transparent 68%), linear-gradient(180deg, transparent 68%, rgba(5,4,13,0.45) 100%)',
              }}
            >
              {/* Calibrated semicircular botanical gauge with degree ticks */}
              <svg
                viewBox="0 0 110 62"
                className="pointer-events-none absolute bottom-3 h-20 w-32"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="hubBucketArc" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#f0c169" />
                    <stop offset="100%" stopColor="#dd8291" />
                  </linearGradient>
                </defs>
                <line
                  x1="10"
                  y1="54"
                  x2="100"
                  y2="54"
                  stroke="rgba(245,242,251,0.10)"
                  strokeWidth="0.8"
                />
                <path
                  d={`M ${55 - arcRadius} 54 A ${arcRadius} ${arcRadius} 0 0 1 ${55 + arcRadius} 54`}
                  fill="none"
                  stroke="rgba(245,242,251,0.09)"
                  strokeWidth="1"
                />
                {/* 5 stage calibration ticks along arc */}
                {[0, 45, 90, 135, 180].map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  const x1 = 55 - Math.cos(rad) * (arcRadius - 2);
                  const y1 = 54 - Math.sin(rad) * (arcRadius - 2);
                  const x2 = 55 - Math.cos(rad) * (arcRadius + 3);
                  const y2 = 54 - Math.sin(rad) * (arcRadius + 3);
                  return (
                    <line
                      key={deg}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="rgba(245,242,251,0.22)"
                      strokeWidth="0.7"
                    />
                  );
                })}
                {bucketRatio > 0 && (
                  <path
                    d={`M ${55 - arcRadius} 54 A ${arcRadius} ${arcRadius} 0 0 1 ${55 + arcRadius} 54`}
                    fill="none"
                    stroke="url(#hubBucketArc)"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeDasharray={arcLength}
                    strokeDashoffset={arcOffset}
                    style={{ transition: 'stroke-dashoffset 0.7s cubic-bezier(0.16, 1, 0.3, 1)' }}
                  />
                )}
              </svg>

              <GrowingPlantSvg
                stage={bucketPlantStage}
                color="#f0c169"
                className="relative z-10 h-20 w-16 transition-opacity duration-300 opacity-90 group-hover:opacity-100"
              />
            </div>
          </StageTile>

          {/* Tile 7 — Song & Letter (Audiophile Platter & Poised Crane) */}
          <StageTile
            numeral="7"
            label="song & letter"
            subtitle={firstStarLit ? 'first star lit' : 'vinyl & letter'}
            ariaLabel="Chapter 7: song and letter"
            delayMs={240}
            accentColor="rose"
            onClick={() => onSelectChapter('letter')}
          >
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{
                background:
                  'radial-gradient(ellipse at 52% 50%, rgba(221,130,145,0.09), transparent 68%)',
              }}
            >
              <div className="absolute top-3 left-3.5 font-mono-meta text-[9px] uppercase tracking-[0.16em] text-[#f5f2fb]/34">
                33&#8531;
              </div>
              {/* Stationary grooved vinyl platter (turns smoothly on hover) + machined tonearm */}
              <div className="relative mr-3.5 flex items-center justify-center">
                <div className="relative h-16 w-16 sm:h-[72px] sm:w-[72px] rounded-full vinyl-disc vinyl-hover-spin flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full vinyl-sheen" />
                  <div className="relative z-10 h-5 w-5 rounded-full bg-gradient-to-br from-[#f0c169] to-[#dd8291] flex items-center justify-center">
                    <div className="h-1.5 w-1.5 rounded-full bg-[#05040d]" />
                  </div>
                </div>
                <svg
                  className="pointer-events-none absolute -top-1 -right-2.5 h-12 w-6 text-[#f5f2fb]/60"
                  viewBox="0 0 24 48"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="16" cy="7" r="2.6" fill="#f0c169" />
                  <path d="M16 9.5 L14 30 L9.5 37" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </div>

              {/* Single sculptural poised origami crane */}
              <div className="relative -ml-0.5 -mt-3">
                <OrigamiCraneSvg
                  className="h-8 w-10 text-[#f5f2fb]/88 transition-colors duration-300 group-hover:text-[#dd8291]"
                  color="currentColor"
                />
              </div>
            </div>
          </StageTile>
        </div>
      </div>

      {/* Footer (visually plain text; discreet 5-tap unlocks Curator Studio) */}
      <footer
        data-testid="hub-footer-signature"
        onClick={handleFooterTap}
        className="mt-12 text-center font-mono-meta text-[11px] tracking-[0.09em] text-[#f5f2fb]/32 select-none"
      >
        {config.couple.footerSignature}
      </footer>
    </main>
  );
};
