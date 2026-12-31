import React, { useEffect, useMemo, useState } from 'react';
import { useCapsuleConfig } from '../context/CapsuleConfigContext';
import type { CapsuleConfig, ReasonEntry } from '../types';
import {
  computeHourlySplit,
  computePolarFingerprint,
  formatHourLabel,
  getMoonPhaseInfo,
  type PolarFingerprintPoint,
  type Wrapped2026Analytics,
} from '../utils/skyMath';
import { GrowingPlantSvg, OrigamiCraneSvg } from './OurSkyMotifs';
import { soundEngine } from '../utils/soundEngine';

interface WrappedChapterProps {
  analytics: Wrapped2026Analytics;
  onReplaySky: () => void;
  onForm2027?: () => void;
  onBurst?: (x: number, y: number, color: string) => void;
}

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'] as const;
const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function useCountUp(target: number, durationMs = 900): number {
  const [val, setVal] = useState(0);

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || target <= 0) {
      setVal(target);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(eased * target));
      if (p < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return val;
}

function formatStarDateTime(ts: number): string {
  const d = new Date(ts);
  const dateStr = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `${dateStr} · ${timeStr}`;
}

/** Renders a gallery-grade 1200x1600 lockscreen poster PNG of the couple's unique 2026 Polar Star Fingerprint */
function downloadCelestialPoster(
  polarPoints: PolarFingerprintPoint[],
  analytics: Wrapped2026Analytics,
  couple: CapsuleConfig['couple']
) {
  const W = 1200;
  const H = 1600;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Deep obsidian-indigo sky backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#100c26');
  bg.addColorStop(0.55, '#070514');
  bg.addColorStop(1, '#05040d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle corner nebulae weighted by couple's ratio
  const gA = ctx.createRadialGradient(W * 0.88, H * 0.08, 0, W * 0.88, H * 0.08, 560);
  gA.addColorStop(0, 'rgba(240,193,105,0.16)');
  gA.addColorStop(1, 'rgba(240,193,105,0)');
  ctx.fillStyle = gA;
  ctx.fillRect(0, 0, W, H);

  const gB = ctx.createRadialGradient(W * 0.12, H * 0.9, 0, W * 0.12, H * 0.9, 560);
  gB.addColorStop(0, 'rgba(221,130,145,0.16)');
  gB.addColorStop(1, 'rgba(221,130,145,0)');
  ctx.fillStyle = gB;
  ctx.fillRect(0, 0, W, H);

  // Architectural outer border frame
  ctx.strokeStyle = 'rgba(245,242,251,0.12)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  // Top Header Typography
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(240,193,105,0.85)';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText('OUR SKY  ·  2026 CELESTIAL FINGERPRINT', W / 2, 134);

  ctx.fillStyle = '#f5f2fb';
  ctx.font = 'italic 600 58px "Fraunces", Georgia, serif';
  ctx.fillText(`${couple.nameA} & ${couple.nameB}`, W / 2, 206);

  // Polar Chart Geometry
  const cx = W / 2;
  const cy = 790;
  const maxR = 420;

  // Concentric hour rings (midnight inner -> late night outer)
  [0.24, 0.48, 0.72, 0.95].forEach((f) => {
    ctx.strokeStyle = f === 0.95 ? 'rgba(245,242,251,0.18)' : 'rgba(245,242,251,0.08)';
    ctx.lineWidth = f === 0.95 ? 1.5 : 1;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * f, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 12 Month meridian rays & labels
  ctx.font = '500 15px "JetBrains Mono", monospace';
  MONTH_SHORT.forEach((m, idx) => {
    const a = (idx / 12) * Math.PI * 2 - Math.PI / 2;
    const x1 = cx + Math.cos(a) * (maxR * 0.24);
    const y1 = cy + Math.sin(a) * (maxR * 0.24);
    const x2 = cx + Math.cos(a) * maxR;
    const y2 = cy + Math.sin(a) * maxR;
    ctx.strokeStyle = 'rgba(245,242,251,0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const lx = cx + Math.cos(a) * (maxR + 34);
    const ly = cy + Math.sin(a) * (maxR + 34) + 5;
    ctx.fillStyle = 'rgba(245,242,251,0.45)';
    ctx.fillText(m, lx, ly);
  });

  // Plot all real 2026 stars
  polarPoints.forEach((pt) => {
    const px = cx + pt.x * maxR;
    const py = cy + pt.y * maxR;
    const color = pt.who === 'A' ? '#f0c169' : '#dd8291';
    const r = pt.isSpecial ? 6.2 : 3.2;

    ctx.fillStyle = color;
    ctx.globalAlpha = pt.isSpecial ? 0.28 : 0.2;
    ctx.beginPath();
    ctx.arc(px, py, r * 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = pt.isSpecial ? 1 : 0.88;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  // Center emblem
  ctx.fillStyle = '#f5f2fb';
  ctx.font = '32px serif';
  ctx.fillText('✦', cx, cy + 11);

  // Bottom Archival Plate Metadata
  const moon = getMoonPhaseInfo(new Date('2026-12-31T23:59:00'));
  ctx.fillStyle = 'rgba(245,242,251,0.88)';
  ctx.font = '500 26px "Fraunces", Georgia, serif';
  ctx.fillText(
    `${analytics.totalStars} Stars  ·  ${analytics.longestStreak}-Day Streak  ·  Peak ${analytics.peakHourLabel}`,
    W / 2,
    1375
  );

  ctx.fillStyle = 'rgba(245,242,251,0.52)';
  ctx.font = '400 17px "JetBrains Mono", monospace';
  ctx.fillText(
    `${couple.nameA.toUpperCase()} ${analytics.countA} (${analytics.pctA}%)   ·   ${couple.nameB.toUpperCase()} ${analytics.countB} (${analytics.pctB}%)   ·   ${moon.name.toUpperCase()}`,
    W / 2,
    1422
  );

  ctx.fillStyle = 'rgba(245,242,251,0.34)';
  ctx.font = '400 15px "JetBrains Mono", monospace';
  ctx.fillText(couple.footerSignature.toUpperCase(), W / 2, 1495);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `our-sky-2026-celestial-fingerprint.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}

const SoundtrackCover: React.FC<{ src: string; index: number; title: string }> = ({
  src,
  index,
  title,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div className="relative flex h-16 w-16 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl border border-[#f5f2fb]/14 bg-gradient-to-br from-[#241f45] via-[#130e2c] to-[#080614]">
        <div className="h-9 w-9 rounded-full vinyl-disc flex items-center justify-center">
          <div className="h-3 w-3 rounded-full bg-[#f0c169]/80" />
        </div>
        <span className="mt-0.5 font-mono-meta text-[8px] text-[#f5f2fb]/45">0{index + 1}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Album cover for ${title}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-16 w-16 shrink-0 rounded-xl object-cover border border-[#f5f2fb]/14"
    />
  );
};

export const WrappedChapter: React.FC<WrappedChapterProps> = ({
  analytics,
  onReplaySky,
  onForm2027,
  onBurst,
}) => {
  const { config, resolveMediaUrl, nameFor } = useCapsuleConfig();
  const animatedTotal = useCountUp(analytics.totalStars, 950);
  const animatedA = useCountUp(analytics.countA, 950);
  const animatedB = useCountUp(analytics.countB, 950);
  const animatedStreak = useCountUp(analytics.longestStreak, 850);

  // Polar Celestial Fingerprint interactive state
  const polarPoints = useMemo(
    () => computePolarFingerprint(analytics.entriesUsed),
    [analytics.entriesUsed]
  );
  const [orbitFilter, setOrbitFilter] = useState<'all' | 'A' | 'B'>('all');
  const [inspectedPolar, setInspectedPolar] = useState<PolarFingerprintPoint | null>(null);

  // 24-Hour Circadian Star Clock state
  const hourlySplit = useMemo(
    () => computeHourlySplit(analytics.entriesUsed),
    [analytics.entriesUsed]
  );
  const [selectedHour, setSelectedHour] = useState<number>(analytics.peakHour);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const activeHour = hoveredHour ?? selectedHour;
  const activeBucket = hourlySplit[activeHour] ?? hourlySplit[0];
  const maxHourTotal = Math.max(1, ...hourlySplit.map((b) => b.total));

  // Sync default selected hour when analytics loads live Firebase data
  useEffect(() => {
    setSelectedHour(analytics.peakHour);
  }, [analytics.peakHour]);

  const [revealedReason, setRevealedReason] = useState<ReasonEntry | null>(null);
  const [reasonPulse, setReasonPulse] = useState(false);

  const monthCounts = analytics.monthCounts ?? new Array<number>(12).fill(0);
  const maxMonth = Math.max(1, ...monthCounts);
  const busiestMonthIdx = monthCounts.indexOf(Math.max(...monthCounts));

  const visiblePolar = useMemo(
    () =>
      orbitFilter === 'all'
        ? polarPoints
        : polarPoints.filter((p) => p.who === orbitFilter),
    [polarPoints, orbitFilter]
  );

  const revealRandomReason = () => {
    const pool = analytics.reasons2026;
    if (pool.length === 0) return;
    let pick = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && revealedReason && pick.id === revealedReason.id) {
      const alt = pool.filter((r) => r.id !== revealedReason.id);
      pick = alt[Math.floor(Math.random() * alt.length)];
    }
    setRevealedReason(pick);
    setReasonPulse(true);
    soundEngine.playPaperWhoosh();
    window.setTimeout(() => setReasonPulse(false), 380);
  };

  // Needle angle for the 24-Hour Circadian Star Clock (00h at top = -90deg -> 0deg rotation offset)
  const needleAngleDeg = (activeHour / 24) * 360;

  return (
    <main
      data-testid="chapter-wrapped"
      className="relative z-10 mx-auto w-full max-w-3xl px-4 pt-24 pb-20 sm:px-8 sm:pt-24"
    >
      {/* Chapter Header */}
      <header className="text-center animate-stage-enter">
        <div className="font-mono-meta text-[11px] uppercase tracking-[0.24em] text-[#f0c169]/80">
          chapter 2 · 2026 observatory
        </div>
        <h1 className="mt-3 font-serif-display text-3xl sm:text-5xl font-medium leading-tight text-[#f5f2fb]">
          2026, <span className="italic font-semibold text-[#f0c169]">wrapped</span>.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm sm:text-[15px] leading-relaxed text-[#f5f2fb]/58">
          Every night you left a light in OurSky, mapped into your year&apos;s celestial signature.
        </p>
      </header>

      {/* PART I: LIVE OURSKY OBSERVATORY */}
      <section aria-labelledby="wrapped-live-heading" className="mt-9 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2
            id="wrapped-live-heading"
            className="font-mono-meta text-[11px] uppercase tracking-[0.2em] text-[#f5f2fb]/50"
          >
            part I · live from our sky
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReplaySky}
              className="min-h-[34px] rounded-full border border-[#f5f2fb]/15 bg-[#0b081b]/70 px-3.5 py-1 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f5f2fb]/80 hover:border-[#f0c169]/45 hover:text-[#f0c169] transition-colors cursor-pointer"
            >
              &#9678; Time-machine
            </button>
            {onForm2027 && (
              <button
                type="button"
                onClick={onForm2027}
                className="min-h-[34px] rounded-full border border-[#f0c169]/30 bg-[#f0c169]/[0.08] px-3.5 py-1 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f0c169] hover:border-[#f0c169]/60 transition-colors cursor-pointer"
              >
                &#10022; Align 2027
              </button>
            )}
          </div>
        </div>

        {/* SIGNATURE INSTRUMENT 1: 2026 CELESTIAL FINGERPRINT (POLAR STAR MAP + LOCKSCREEN POSTER) */}
        <div className="glass-card rounded-2xl p-6 sm:p-8 animate-stage-enter">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <div className="font-mono-meta text-[10px] uppercase tracking-[0.2em] text-[#f0c169]/80">
                your 2026 celestial fingerprint
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <span
                  data-testid="wrapped-total-stars"
                  className="font-serif-display text-5xl sm:text-6xl font-semibold tracking-tight text-[#f5f2fb] tabular-nums"
                >
                  {animatedTotal}
                </span>
                <span className="font-serif-display italic text-lg text-[#f5f2fb]/55">
                  stars plotted by day &amp; hour
                </span>
              </div>
            </div>

            {/* Orbit Filter Tabs (Both / Inno / Yuki) */}
            <div
              className="inline-flex self-start sm:self-auto rounded-xl border border-[#f5f2fb]/12 bg-[#080614]/75 p-1"
              role="group"
              aria-label="Filter celestial fingerprint by author"
            >
              {(
                [
                  { id: 'all', label: 'Both' },
                  { id: 'A', label: config.couple.nameA },
                  { id: 'B', label: config.couple.nameB },
                ] as const
              ).map((tab) => {
                const active = orbitFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setOrbitFilter(tab.id);
                      setInspectedPolar(null);
                      soundEngine.playChime();
                    }}
                    className={`min-h-[30px] rounded-lg px-3 py-1 font-mono-meta text-[10px] uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                      active
                        ? tab.id === 'B'
                          ? 'bg-[#dd8291]/20 text-[#dd8291]'
                          : 'bg-[#f0c169]/20 text-[#f0c169]'
                        : 'text-[#f5f2fb]/50 hover:text-[#f5f2fb]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Polar Star Map SVG + Side Readout */}
          <div className="mt-6 grid grid-cols-1 md:grid-cols-[1fr_220px] items-center gap-6">
            <div className="relative mx-auto w-full max-w-[320px] aspect-square">
              <svg
                data-testid="polar-fingerprint-svg"
                viewBox="-122 -122 244 244"
                className="h-full w-full"
                role="img"
                aria-label={`Polar star map plotting ${visiblePolar.length} real 2026 stars by month and hour`}
              >
                {/* Concentric hour-of-day rings */}
                {[24, 48, 72, 95].map((r) => (
                  <circle
                    key={r}
                    cx="0"
                    cy="0"
                    r={r}
                    fill="none"
                    stroke={r === 95 ? 'rgba(245,242,251,0.16)' : 'rgba(245,242,251,0.065)'}
                    strokeWidth={r === 95 ? 0.9 : 0.6}
                  />
                ))}

                {/* 12 Month meridians & outer labels */}
                {MONTH_SHORT.map((m, idx) => {
                  const a = (idx / 12) * Math.PI * 2 - Math.PI / 2;
                  const x1 = Math.cos(a) * 24;
                  const y1 = Math.sin(a) * 24;
                  const x2 = Math.cos(a) * 95;
                  const y2 = Math.sin(a) * 95;
                  const lx = Math.cos(a) * 109;
                  const ly = Math.sin(a) * 109;
                  return (
                    <g key={m}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="rgba(245,242,251,0.06)"
                        strokeWidth="0.6"
                      />
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="rgba(245,242,251,0.38)"
                        fontSize="6.8"
                        fontFamily="'JetBrains Mono', monospace"
                      >
                        {m}
                      </text>
                    </g>
                  );
                })}

                {/* Real plotted 2026 stars */}
                {visiblePolar.map((pt) => {
                  const px = pt.x * 95;
                  const py = pt.y * 95;
                  const isSelected = inspectedPolar?.id === pt.id;
                  const color = pt.who === 'A' ? '#f0c169' : '#dd8291';
                  return (
                    <g
                      key={pt.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setInspectedPolar(pt)}
                      onClick={() => {
                        setInspectedPolar(pt);
                        soundEngine.playChime();
                      }}
                    >
                      {isSelected && (
                        <circle
                          cx={px}
                          cy={py}
                          r={6.5}
                          fill="none"
                          stroke="#f5f2fb"
                          strokeWidth="0.8"
                          opacity="0.8"
                        />
                      )}
                      <circle
                        cx={px}
                        cy={py}
                        r={pt.isSpecial ? 2.8 : 1.55}
                        fill={color}
                        opacity={isSelected ? 1 : pt.isSpecial ? 0.96 : 0.78}
                      />
                    </g>
                  );
                })}

                {/* Center star emblem */}
                <text
                  x="0"
                  y="0"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="rgba(245,242,251,0.55)"
                  fontSize="11"
                >
                  &#10022;
                </text>
              </svg>
            </div>

            {/* Side Legend, Inspected Star Detail, & Lockscreen Poster Export */}
            <div className="flex flex-col justify-between gap-4">
              <div className="space-y-2.5 font-mono-meta text-xs">
                <div className="flex items-center justify-between border-b border-[#f5f2fb]/[0.07] pb-2">
                  <span className="text-[#f0c169]">{config.couple.nameA}</span>
                  <span className="text-[#f5f2fb]/80 tabular-nums">
                    {animatedA} ({analytics.pctA}%)
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-[#f5f2fb]/[0.07] pb-2">
                  <span className="text-[#dd8291]">{config.couple.nameB}</span>
                  <span className="text-[#f5f2fb]/80 tabular-nums">
                    {animatedB} ({analytics.pctB}%)
                  </span>
                </div>
                <p className="text-[10px] leading-relaxed text-[#f5f2fb]/42">
                  Angle = month (Jan&ndash;Dec). Distance from center = hour of day. Tap any dot to inspect that night.
                </p>
              </div>

              {/* Live inspected star card */}
              <div className="rounded-xl border border-[#f5f2fb]/10 bg-[#080614]/65 p-3 min-h-[78px] flex flex-col justify-center">
                {inspectedPolar ? (
                  <>
                    <div className="font-mono-meta text-[10px] text-[#f0c169]">
                      {nameFor(inspectedPolar.who)} · {formatStarDateTime(inspectedPolar.time)}
                    </div>
                    {inspectedPolar.milestoneLabel && (
                      <div className="mt-0.5 font-mono-meta text-[9px] uppercase tracking-[0.14em] text-[#dd8291]">
                        &#10022; {inspectedPolar.milestoneLabel}
                      </div>
                    )}
                    <div className="mt-1 font-serif-display italic text-xs text-[#f5f2fb]/82 line-clamp-2">
                      {inspectedPolar.note
                        ? `“${inspectedPolar.note}”`
                        : 'A quiet star lit without words.'}
                    </div>
                  </>
                ) : (
                  <div className="font-serif-display italic text-xs text-[#f5f2fb]/45 text-center">
                    Hover or tap any star on your chart to read its night.
                  </div>
                )}
              </div>

              <button
                type="button"
                data-testid="download-poster-btn"
                onClick={() => {
                  soundEngine.playChime();
                  downloadCelestialPoster(polarPoints, analytics, config.couple);
                }}
                className="w-full min-h-[40px] rounded-xl border border-[#f0c169]/35 bg-[#f0c169]/[0.09] px-3.5 py-2 font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f0c169] hover:bg-[#f0c169]/18 transition-colors cursor-pointer"
              >
                Save lockscreen star map
              </button>
            </div>
          </div>

          {/* Architectural Gold vs Rose Split Bar with Precision Hairline Seam */}
          <div className="mt-6 pt-5 border-t border-[#f5f2fb]/[0.07]">
            <div className="relative flex items-center">
              <div
                className="flex h-2 w-full overflow-hidden rounded-full bg-[#f5f2fb]/10"
                role="img"
                aria-label={`${config.couple.nameA} lit ${analytics.pctA}% of stars, ${config.couple.nameB} lit ${analytics.pctB}%`}
              >
                <div
                  className="h-full bg-gradient-to-r from-[#f0c169]/70 to-[#f0c169] transition-all duration-1000 ease-out"
                  style={{ width: `${analytics.pctA}%` }}
                />
                <div
                  className="h-full bg-gradient-to-r from-[#dd8291] to-[#dd8291]/70 transition-all duration-1000 ease-out"
                  style={{ width: `${analytics.pctB}%` }}
                />
              </div>

              {analytics.totalStars > 0 && analytics.pctA > 4 && analytics.pctA < 96 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-4 w-[1.5px] bg-[#f5f2fb]/90 shadow-[0_0_8px_rgba(245,242,251,0.45)] transition-all duration-1000 ease-out"
                  style={{ left: `${analytics.pctA}%` }}
                />
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-between font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f5f2fb]/42">
              <span>{config.couple.nameA} · gold</span>
              <span>{config.couple.nameB} · rose</span>
            </div>
          </div>
        </div>

        {/* Temporal Insights Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* SIGNATURE INSTRUMENT 2: 24-HOUR CIRCADIAN STAR CLOCK */}
          <div
            className="glass-card rounded-2xl p-5 sm:p-6 sm:col-span-2 animate-stage-enter"
            style={{ animationDelay: '70ms' }}
            onMouseLeave={() => setHoveredHour(null)}
          >
            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] items-center gap-6">
              {/* Precision 24-Hour Radial Star Clock Dial */}
              <div className="relative mx-auto w-[240px] sm:w-[256px] aspect-square">
                <svg
                  data-testid="circadian-star-clock"
                  viewBox="-118 -118 236 236"
                  className="h-full w-full"
                  role="group"
                  aria-label={`24-hour circadian star clock peaking at ${analytics.peakHourLabel}`}
                >
                  {/* Base clock rings */}
                  <circle cx="0" cy="0" r="96" fill="none" stroke="rgba(245,242,251,0.12)" strokeWidth="0.8" />
                  <circle cx="0" cy="0" r="34" fill="rgba(8,6,20,0.72)" stroke="rgba(245,242,251,0.14)" strokeWidth="0.8" />

                  {/* 24 radial rays (Inno gold inner-to-mid + Yuki rose stacked outward) */}
                  {hourlySplit.map((bucket) => {
                    const angleRad = (bucket.hour / 24) * Math.PI * 2 - Math.PI / 2;
                    const cos = Math.cos(angleRad);
                    const sin = Math.sin(angleRad);
                    const isSelected = activeHour === bucket.hour;
                    const isPeak = bucket.hour === analytics.peakHour && bucket.total > 0;
                    const totalLen = bucket.total > 0 ? 10 + (bucket.total / maxHourTotal) * 48 : 5;
                    const lenA = bucket.total > 0 ? totalLen * (bucket.countA / bucket.total) : 0;

                    const r0 = 37;
                    const rMid = r0 + lenA;
                    const rEnd = r0 + totalLen;

                    return (
                      <g
                        key={bucket.hour}
                        data-testid={`hour-bar-${bucket.hour}`}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredHour(bucket.hour)}
                        onClick={() => {
                          setSelectedHour(bucket.hour);
                          soundEngine.playChime();
                        }}
                      >
                        {/* Generous invisible hit wedge */}
                        <line
                          x1={cos * 32}
                          y1={sin * 32}
                          x2={cos * 94}
                          y2={sin * 94}
                          stroke="transparent"
                          strokeWidth="12"
                        />

                        {/* Subtle baseline tick */}
                        <line
                          x1={cos * r0}
                          y1={sin * r0}
                          x2={cos * (r0 + 5)}
                          y2={sin * (r0 + 5)}
                          stroke="rgba(245,242,251,0.14)"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                        />

                        {/* Inno Gold segment */}
                        {bucket.countA > 0 && (
                          <line
                            x1={cos * r0}
                            y1={sin * r0}
                            x2={cos * rMid}
                            y2={sin * rMid}
                            stroke="#f0c169"
                            strokeWidth={isSelected ? 4.2 : isPeak ? 3.2 : 2.2}
                            strokeOpacity={isSelected ? 1 : isPeak ? 0.92 : 0.65}
                            strokeLinecap="round"
                          />
                        )}

                        {/* Yuki Rose segment */}
                        {bucket.countB > 0 && (
                          <line
                            x1={cos * (bucket.countA > 0 ? rMid : r0)}
                            y1={sin * (bucket.countA > 0 ? rMid : r0)}
                            x2={cos * rEnd}
                            y2={sin * rEnd}
                            stroke="#dd8291"
                            strokeWidth={isSelected ? 4.2 : isPeak ? 3.2 : 2.2}
                            strokeOpacity={isSelected ? 1 : isPeak ? 0.92 : 0.68}
                            strokeLinecap="round"
                          />
                        )}
                      </g>
                    );
                  })}

                  {/* Rotating precision observatory needle */}
                  <g
                    style={{
                      transform: `rotate(${needleAngleDeg}deg)`,
                      transition: 'transform 0.38s cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    <line
                      x1="0"
                      y1="-34"
                      x2="0"
                      y2="-91"
                      stroke="#f5f2fb"
                      strokeWidth="0.9"
                      strokeOpacity="0.6"
                      strokeDasharray="2 2"
                    />
                    <circle cx="0" cy="-96" r="2.6" fill="#f0c169" />
                  </g>

                  {/* Cardinal 24h markers */}
                  {[
                    { label: '00', x: 0, y: -107 },
                    { label: '06', x: 107, y: 0 },
                    { label: '12', x: 0, y: 107 },
                    { label: '18', x: -107, y: 0 },
                  ].map((c) => (
                    <text
                      key={c.label}
                      x={c.x}
                      y={c.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="rgba(245,242,251,0.44)"
                      fontSize="8"
                      fontFamily="'JetBrains Mono', monospace"
                    >
                      {c.label}
                    </text>
                  ))}

                  {/* Center hour readout */}
                  <text
                    x="0"
                    y="-4"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#f0c169"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="'JetBrains Mono', monospace"
                  >
                    {String(activeHour).padStart(2, '0')}:00
                  </text>
                  <text
                    x="0"
                    y="11"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="rgba(245,242,251,0.55)"
                    fontSize="7.5"
                    fontFamily="'JetBrains Mono', monospace"
                  >
                    {activeBucket.total} {activeBucket.total === 1 ? 'star' : 'stars'}
                  </text>
                </svg>
              </div>

              {/* Right Column: Live Hour Readout + Real Memory Quote From That Hour */}
              <div className="flex flex-col justify-between gap-4">
                <div>
                  <div className="font-mono-meta text-[10px] uppercase tracking-[0.2em] text-[#f5f2fb]/48">
                    {activeHour === analytics.peakHour
                      ? '24-hour circadian clock · peak hour'
                      : '24-hour circadian clock · tap any ray'}
                  </div>
                  <div
                    data-testid="wrapped-hour-readout"
                    className="mt-1.5 font-serif-display italic text-3xl sm:text-4xl font-medium text-[#f0c169]"
                  >
                    {formatHourLabel(activeHour)}
                  </div>
                  <div className="mt-2 flex items-center gap-4 font-mono-meta text-xs tabular-nums">
                    <span className="text-[#f0c169]">
                      {config.couple.nameA} · {activeBucket.countA}
                    </span>
                    <span className="text-[#dd8291]">
                      {config.couple.nameB} · {activeBucket.countB}
                    </span>
                    <span className="text-[#f5f2fb]/45">
                      total {activeBucket.total}
                    </span>
                  </div>
                </div>

                {/* Real star sent during this exact hour */}
                <div className="rounded-xl border border-[#f5f2fb]/10 bg-[#080614]/65 p-4">
                  <div className="font-mono-meta text-[9px] uppercase tracking-[0.2em] text-[#f5f2fb]/42">
                    memory from the {formatHourLabel(activeHour).toLowerCase()} hour
                  </div>
                  {activeBucket.sampleStar ? (
                    <>
                      <p className="mt-1.5 font-serif-display italic text-sm leading-relaxed text-[#f5f2fb]/88">
                        {activeBucket.sampleStar.note
                          ? `“${activeBucket.sampleStar.note}”`
                          : activeBucket.sampleStar.milestoneLabel || activeBucket.sampleStar.countLabel
                          ? `✦ ${[activeBucket.sampleStar.milestoneLabel, activeBucket.sampleStar.countLabel]
                              .filter(Boolean)
                              .join(' · ')}`
                          : `${nameFor(activeBucket.sampleStar.who)} sent a quiet star at this hour.`}
                      </p>
                      <div className="mt-2 font-mono-meta text-[10px] text-[#f5f2fb]/48">
                        {nameFor(activeBucket.sampleStar.who)} ·{' '}
                        {formatStarDateTime(activeBucket.sampleStar.time)}
                      </div>
                    </>
                  ) : (
                    <p className="mt-1.5 font-serif-display italic text-sm text-[#f5f2fb]/42">
                      A quiet hour — you were probably asleep or already together.
                    </p>
                  )}
                </div>

                {/* Quick hour jump pills */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { h: analytics.peakHour, label: `Peak (${formatHourLabel(analytics.peakHour)})` },
                    { h: 0, label: 'Midnight' },
                    { h: 22, label: '10 PM' },
                  ]
                    .filter((item, idx, arr) => arr.findIndex((x) => x.h === item.h) === idx)
                    .map((item) => (
                      <button
                        key={item.h}
                        type="button"
                        onClick={() => {
                          setSelectedHour(item.h);
                          soundEngine.playChime();
                        }}
                        className={`min-h-[30px] rounded-full border px-3 py-0.5 font-mono-meta text-[10px] transition-colors cursor-pointer ${
                          activeHour === item.h
                            ? 'border-[#f0c169]/50 bg-[#f0c169]/15 text-[#f0c169]'
                            : 'border-[#f5f2fb]/12 bg-[#f5f2fb]/[0.03] text-[#f5f2fb]/60 hover:text-[#f5f2fb]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          </div>

          {/* Busiest Month + 12-Month 2026 Arc Sparkline */}
          <div className="glass-card rounded-2xl p-5 flex flex-col justify-between animate-stage-enter" style={{ animationDelay: '120ms' }}>
            <div>
              <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/50">
                busiest month
              </div>
              <div className="mt-2 font-serif-display italic text-2xl sm:text-3xl font-medium text-[#f5f2fb]">
                {analytics.busiestMonthLabel}
              </div>
              <div className="mt-1 font-mono-meta text-xs text-[#dd8291]">
                {analytics.busiestMonthCount} stars lit
              </div>
            </div>

            {/* 12-Month Sparkline */}
            <div className="mt-4 pt-3 border-t border-[#f5f2fb]/[0.07]">
              <div
                data-testid="wrapped-month-sparkline"
                className="flex h-10 items-end gap-1"
                role="img"
                aria-label="12-month star count distribution across the year"
              >
                {monthCounts.map((count, mIdx) => {
                  const pct = count > 0 ? Math.max(14, Math.round((count / maxMonth) * 100)) : 8;
                  const isBusiest = mIdx === busiestMonthIdx && count > 0;
                  return (
                    <div
                      key={mIdx}
                      title={`${MONTH_NAMES[mIdx]}: ${count} star${count === 1 ? '' : 's'}`}
                      className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                    >
                      <div className="w-full flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t-[2px] transition-all duration-500 ${
                            isBusiest
                              ? 'bg-gradient-to-t from-[#dd8291] to-[#f0c169]'
                              : count > 0
                              ? 'bg-[#f5f2fb]/30'
                              : 'bg-[#f5f2fb]/08'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span
                        className={`font-mono-meta text-[8px] leading-none ${
                          isBusiest ? 'text-[#f0c169]' : 'text-[#f5f2fb]/35'
                        }`}
                      >
                        {MONTH_INITIALS[mIdx]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Longest Streak */}
          <div className="glass-card rounded-2xl p-5 flex flex-col justify-between animate-stage-enter" style={{ animationDelay: '160ms' }}>
            <div>
              <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/50">
                longest consecutive streak
              </div>
              <div className="mt-2 font-serif-display italic text-2xl sm:text-3xl font-medium text-[#f5f2fb] tabular-nums">
                {animatedStreak} {animatedStreak === 1 ? 'day' : 'days'}
              </div>
              <div className="mt-1 font-mono-meta text-xs text-[#f0c169]">
                unbroken sky run
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#f5f2fb]/[0.07] flex items-center justify-between font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f5f2fb]/40">
              <span>consecutive nights</span>
              <span className="text-[#f0c169]/75">2026</span>
            </div>
          </div>

          {/* First & Final Star */}
          <div className="glass-card rounded-2xl p-5 sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-5 animate-stage-enter" style={{ animationDelay: '200ms' }}>
            <div>
              <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f0c169]/80">
                first star of the year
              </div>
              {analytics.firstStar ? (
                <>
                  <div className="mt-1.5 text-sm font-medium text-[#f5f2fb]">
                    {nameFor(analytics.firstStar.who)} · {formatStarDateTime(analytics.firstStar.time)}
                  </div>
                  {analytics.firstStar.note && (
                    <p className="mt-1.5 font-serif-display italic text-sm text-[#f5f2fb]/70">
                      &ldquo;{analytics.firstStar.note}&rdquo;
                    </p>
                  )}
                </>
              ) : (
                <div className="mt-1.5 text-sm text-[#f5f2fb]/45">Waiting on the first star</div>
              )}
            </div>

            <div className="sm:border-l sm:border-[#f5f2fb]/10 sm:pl-5">
              <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#dd8291]/85">
                final star of the year
              </div>
              {analytics.finalStar ? (
                <>
                  <div className="mt-1.5 text-sm font-medium text-[#f5f2fb]">
                    {nameFor(analytics.finalStar.who)} · {formatStarDateTime(analytics.finalStar.time)}
                  </div>
                  {analytics.finalStar.note && (
                    <p className="mt-1.5 font-serif-display italic text-sm text-[#f5f2fb]/70">
                      &ldquo;{analytics.finalStar.note}&rdquo;
                    </p>
                  )}
                </>
              ) : (
                <div className="mt-1.5 text-sm text-[#f5f2fb]/45">None recorded yet</div>
              )}
            </div>
          </div>
        </div>

        {/* Cross-Room Summary Strip: Reasons (Origami Crane) + Habit Garden */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="glass-card rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/50">
                  folded origami reasons
                </div>
                <div className="mt-1.5 font-serif-display text-3xl font-medium text-[#f5f2fb] tabular-nums">
                  {analytics.totalReasons}
                </div>
              </div>

              <button
                type="button"
                onClick={revealRandomReason}
                aria-label="Unfold a random 2026 reason"
                className="group flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border border-[#f5f2fb]/14 bg-[#f5f2fb]/[0.03] px-3.5 py-2 whitespace-nowrap transition-colors hover:border-[#f0c169]/45 hover:bg-[#f0c169]/[0.08] active:scale-[0.985] cursor-pointer"
              >
                <OrigamiCraneSvg className="h-5 w-7 shrink-0 text-[#f0c169]" color="currentColor" />
                <span className="font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f5f2fb]/80 whitespace-nowrap">
                  unfold one
                </span>
              </button>
            </div>

            {revealedReason ? (
              <div
                data-testid="revealed-reason-card"
                className={`paper-crease rounded-xl border border-[#f5f2fb]/12 bg-[#f5f2fb]/[0.03] p-3.5 transition-opacity duration-300 ${
                  reasonPulse ? 'opacity-75' : 'opacity-100'
                }`}
              >
                <p className="font-serif-display italic text-sm leading-relaxed text-[#f5f2fb]">
                  &ldquo;{revealedReason.text}&rdquo;
                </p>
                <div className="mt-2 font-mono-meta text-[10px] text-[#f0c169]">
                  — {nameFor(revealedReason.author)} ·{' '}
                  {new Date(revealedReason.time).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#f5f2fb]/48">
                Unfold an archived reason left in OurSky across 2026.
              </p>
            )}
          </div>

          <div className="glass-card rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/50">
                  habit garden
                </div>
                <div className="mt-1.5 font-serif-display text-3xl font-medium text-[#f5f2fb] tabular-nums">
                  {analytics.totalHabits}{' '}
                  <span className="text-base font-normal italic text-[#f5f2fb]/60">planted</span>
                </div>
              </div>
              <div className="text-right font-mono-meta text-xs text-[#dd8291]">
                &#9825; {analytics.totalCheers} cheers
              </div>
            </div>

            {analytics.topBloomingHabits.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {analytics.topBloomingHabits.slice(0, 4).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center gap-2 rounded-xl border border-[#f5f2fb]/10 bg-[#f5f2fb]/[0.03] px-2.5 py-2"
                  >
                    <GrowingPlantSvg
                      stage={h.stage}
                      color={h.owner === 'A' ? '#f0c169' : '#dd8291'}
                      className="h-10 w-8 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-[#f5f2fb]">{h.text}</div>
                      <div className="font-mono-meta text-[10px] text-[#f5f2fb]/50">
                        {h.bestStreak}d best
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#f5f2fb]/50">No garden streaks archived yet.</p>
            )}
          </div>
        </div>

        {/* Interactive Milestone Stars Shelf */}
        {analytics.milestoneStars.length > 0 && (
          <div className="pt-1">
            <div className="mb-3 flex items-center justify-between font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/48">
              <span>milestone stars shelf ({analytics.milestoneStars.length})</span>
              <span className="text-[#f5f2fb]/34">tap to highlight</span>
            </div>
            <div className="thin-scroll flex gap-3 overflow-x-auto pb-2 snap-x">
              {analytics.milestoneStars.map((ms) => {
                const isGold = ms.who === 'A';
                const label = [ms.milestoneLabel, ms.countLabel].filter(Boolean).join(' · ');
                return (
                  <button
                    key={ms.id}
                    type="button"
                    onClick={(e) => {
                      soundEngine.playChime();
                      const rect = e.currentTarget.getBoundingClientRect();
                      onBurst?.(
                        rect.left + rect.width / 2,
                        rect.top + rect.height / 2,
                        isGold ? '#f0c169' : '#dd8291'
                      );
                    }}
                    className="snap-start shrink-0 w-56 glass-card rounded-2xl p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#f0c169]/35 active:scale-[0.98] cursor-pointer"
                  >
                    <div
                      className={`font-mono-meta text-[11px] font-medium ${
                        isGold ? 'text-[#f0c169]' : 'text-[#dd8291]'
                      }`}
                    >
                      &#10022; {label}
                    </div>
                    <div className="mt-1.5 font-mono-meta text-[10px] text-[#f5f2fb]/50">
                      {nameFor(ms.who)} · {formatStarDateTime(ms.time)}
                    </div>
                    {ms.note && (
                      <p className="mt-2 font-serif-display italic text-xs leading-relaxed text-[#f5f2fb]/80 line-clamp-2">
                        &ldquo;{ms.note}&rdquo;
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* PART II: CUSTOM 2026 KEEPSAKE CARDS (CONFIG.wrapped) */}
      <section aria-labelledby="wrapped-keepsakes-heading" className="mt-12 space-y-4">
        <h2
          id="wrapped-keepsakes-heading"
          className="font-mono-meta text-[11px] uppercase tracking-[0.2em] text-[#f5f2fb]/50"
        >
          part II · 2026 keepsakes
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="glass-card rounded-2xl p-5">
            <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f0c169]/80">
              time together
            </div>
            <div className="mt-2 font-serif-display italic text-2xl font-medium text-[#f5f2fb]">
              {config.wrapped.timeTogether.value}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#f5f2fb]/60">
              {config.wrapped.timeTogether.caption}
            </p>
          </div>

          <div className="glass-card rounded-2xl p-5">
            <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#dd8291]/85">
              phrase of the year
            </div>
            <div className="mt-2 font-serif-display italic text-2xl font-medium text-[#f5f2fb]">
              &ldquo;{config.wrapped.phraseOfTheYear.phrase}&rdquo;
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#f5f2fb]/60">
              {config.wrapped.phraseOfTheYear.context}
            </p>
          </div>

          <div className="glass-card rounded-2xl p-5 sm:col-span-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f0c169]/80">
                core memory
              </div>
              <div className="font-mono-meta text-[10px] text-[#f5f2fb]/45">
                {config.wrapped.coreMemory.date}
              </div>
            </div>
            <h3 className="mt-2 font-serif-display italic text-xl sm:text-2xl font-medium text-[#f5f2fb]">
              {config.wrapped.coreMemory.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#f5f2fb]/70">
              {config.wrapped.coreMemory.detail}
            </p>
          </div>

          <div className="glass-card rounded-2xl p-5 sm:col-span-2">
            <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#dd8291]/85">
              comfort show
            </div>
            <h3 className="mt-2 font-serif-display italic text-xl font-medium text-[#f5f2fb]">
              {config.wrapped.comfortShow.title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#f5f2fb]/65">
              {config.wrapped.comfortShow.note}
            </p>
          </div>

          <div className="glass-card rounded-2xl p-5 sm:col-span-2">
            <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f0c169]/80">
              top 3 soundtrack of 2026
            </div>
            <div className="mt-4 space-y-3.5">
              {config.wrapped.topSoundtrack.map((track, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3.5 border-b border-[#f5f2fb]/[0.07] pb-3.5 last:border-b-0 last:pb-0"
                >
                  <SoundtrackCover src={resolveMediaUrl(track.coverPath)} index={idx} title={track.title} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono-meta text-[11px] text-[#f0c169]/80">0{idx + 1}</span>
                      <span className="truncate font-serif-display italic text-base font-medium text-[#f5f2fb]">
                        {track.title}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono-meta text-[11px] text-[#f5f2fb]/55 truncate">
                      {track.artist}
                    </div>
                    <p className="mt-1 text-xs text-[#f5f2fb]/60">{track.note}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};
