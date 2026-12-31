import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCapsuleConfig } from '../context/CapsuleConfigContext';
import type { ChapterId, StarEntry } from '../types';
import {
  computeActiveTimelineBounds,
  computeSpotlightMoments,
  getMoonPhaseInfo,
  type SpotlightMoment,
} from '../utils/skyMath';
import { soundEngine } from '../utils/soundEngine';

const CONSTELLATION_DOORS: Array<{
  id: Exclude<ChapterId, 'hub'>;
  digit: string;
  title: string;
  accent: string;
}> = [
  { id: 'wrapped', digit: '2', title: 'Wrapped', accent: '#f0c169' },
  { id: 'highlights', digit: '0', title: 'Highlights', accent: '#dd8291' },
  { id: 'bucketlist', digit: '2', title: 'Wishes', accent: '#f0c169' },
  { id: 'letter', digit: '7', title: 'Letter', accent: '#dd8291' },
];

interface ObservatoryOverlayProps {
  open: boolean;
  initialMode: 'timemachine' | '2027';
  entries: StarEntry[];
  onSetTimeMachineDate: (ts: number | null) => void;
  onSetFormation: (mode: 'cosmos' | '2027') => void;
  onSetSpotlightStar: (starId: string | null) => void;
  onSelectChapter?: (chapter: ChapterId) => void;
  onExportSky: () => void;
  onClose: () => void;
}

export const ObservatoryOverlay: React.FC<ObservatoryOverlayProps> = ({
  open,
  initialMode,
  entries,
  onSetTimeMachineDate,
  onSetFormation,
  onSetSpotlightStar,
  onSelectChapter,
  onExportSky,
  onClose,
}) => {
  const { config, nameFor } = useCapsuleConfig();
  const sortedEntries = useMemo(() => [...entries].sort((a, b) => a.time - b.time), [entries]);

  // Start cleanly in the month stars actually began instead of empty earlier months
  const { minTs, maxTs, months } = useMemo(
    () => computeActiveTimelineBounds(sortedEntries),
    [sortedEntries]
  );

  // Curated chronological milestones + real Inno/Yuki message stars to pause & highlight
  const spotlights = useMemo(
    () => computeSpotlightMoments(sortedEntries, minTs, maxTs, 8),
    [sortedEntries, minTs, maxTs]
  );

  const [formation2027, setFormation2027] = useState(initialMode === '2027');
  const [progress, setProgress] = useState(initialMode === '2027' ? 1 : 0);
  const [isPlaying, setIsPlaying] = useState(initialMode === 'timemachine');
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [activeSpotlight, setActiveSpotlight] = useState<SpotlightMoment | null>(null);
  const [spotlightHoldPct, setSpotlightHoldPct] = useState(0);

  const progressRef = useRef(progress);
  progressRef.current = progress;
  const speedRef = useRef<1 | 2 | 4>(speed);
  speedRef.current = speed;

  const visitedSpotlightsRef = useRef<Set<string>>(new Set());
  const pauseStateRef = useRef<{
    moment: SpotlightMoment;
    elapsedMs: number;
  } | null>(null);
  const lingerMsRef = useRef<number>(0);
  const lastBellIdxRef = useRef(-1);

  const clearSpotlight = useCallback(() => {
    pauseStateRef.current = null;
    lingerMsRef.current = 0;
    setActiveSpotlight(null);
    setSpotlightHoldPct(0);
    onSetSpotlightStar(null);
  }, [onSetSpotlightStar]);

  // Sync mode when overlay opens or closes
  useEffect(() => {
    if (!open) {
      pauseStateRef.current = null;
      visitedSpotlightsRef.current.clear();
      setActiveSpotlight(null);
      setSpotlightHoldPct(0);
      onSetTimeMachineDate(null);
      onSetFormation('cosmos');
      onSetSpotlightStar(null);
      return;
    }

    visitedSpotlightsRef.current.clear();
    pauseStateRef.current = null;
    setActiveSpotlight(null);
    setSpotlightHoldPct(0);
    onSetSpotlightStar(null);

    if (initialMode === '2027') {
      setFormation2027(true);
      setIsPlaying(false);
      setProgress(1);
      onSetTimeMachineDate(null);
      onSetFormation('2027');
      soundEngine.playFinaleChord();
    } else {
      setFormation2027(false);
      setProgress(0);
      progressRef.current = 0;
      setIsPlaying(true);
      lastBellIdxRef.current = -1;
      onSetFormation('cosmos');
    }
  }, [open, initialMode, onSetFormation, onSetTimeMachineDate, onSetSpotlightStar]);

  const currentTs = Math.round(minTs + progress * (maxTs - minTs));

  // Push live scrub date & formation state to SkyCanvas
  useEffect(() => {
    if (!open) return;
    if (formation2027) {
      onSetTimeMachineDate(null);
      onSetSpotlightStar(null);
      onSetFormation('2027');
    } else {
      onSetFormation('cosmos');
      onSetTimeMachineDate(currentTs);
    }
  }, [open, formation2027, currentTs, onSetFormation, onSetTimeMachineDate, onSetSpotlightStar]);

  // Guided chronological auto-playback: calm 28s default sweep (with 1x/2x/4x speed) + brief breath on highlights
  useEffect(() => {
    if (!open || !isPlaying || formation2027) return;
    let rafId = 0;
    let lastNow = performance.now();

    const step = (now: number) => {
      const dtMs = Math.min(60, now - lastNow);
      lastNow = now;
      const curSpeed = speedRef.current;

      // Brief, graceful pause on a highlighted milestone or message star before resuming
      if (pauseStateRef.current) {
        const effectivePauseMs =
          pauseStateRef.current.moment.pauseMs / (curSpeed === 4 ? 1.9 : curSpeed === 2 ? 1.35 : 1);
        pauseStateRef.current.elapsedMs += dtMs;
        const pct = Math.min(1, pauseStateRef.current.elapsedMs / effectivePauseMs);
        setSpotlightHoldPct(pct);

        if (pauseStateRef.current.elapsedMs >= effectivePauseMs) {
          pauseStateRef.current = null;
          // Release sky reticle immediately so stars flow forward, while card lingers briefly to finish reading
          onSetSpotlightStar(null);
          lingerMsRef.current = 1150 / (curSpeed === 4 ? 1.8 : 1);
        }
        rafId = requestAnimationFrame(step);
        return;
      }

      // Let the previous spotlight card linger quietly while stars resume gliding forward
      if (lingerMsRef.current > 0) {
        lingerMsRef.current -= dtMs;
        if (lingerMsRef.current <= 0) {
          lingerMsRef.current = 0;
          setActiveSpotlight(null);
          setSpotlightHoldPct(0);
        }
      }

      const prevP = progressRef.current;
      // Calm 28s default sweep at 1x so individual smaller stars appear gracefully; scales with 2x / 4x speed toggle
      const nextP = prevP + (dtMs * curSpeed) / 28000;

      // Check if we crossed an unvisited spotlight moment
      let triggered: SpotlightMoment | null = null;
      for (let i = 0; i < spotlights.length; i++) {
        const m = spotlights[i];
        if (visitedSpotlightsRef.current.has(m.starId)) continue;
        if (m.progress >= prevP - 0.0005 && m.progress <= nextP + 0.0005) {
          triggered = m;
          break;
        }
      }

      if (triggered) {
        visitedSpotlightsRef.current.add(triggered.starId);
        progressRef.current = triggered.progress;
        setProgress(triggered.progress);
        lingerMsRef.current = 0;
        pauseStateRef.current = { moment: triggered, elapsedMs: 0 };
        setActiveSpotlight(triggered);
        setSpotlightHoldPct(0);
        onSetSpotlightStar(triggered.starId);
        if (triggered.kind === 'milestone') {
          soundEngine.playChime();
        } else {
          soundEngine.playPentatonicBell(visitedSpotlightsRef.current.size);
        }
        rafId = requestAnimationFrame(step);
        return;
      }

      if (nextP >= 1) {
        progressRef.current = 1;
        setProgress(1);
        setIsPlaying(false);
        clearSpotlight();
        setFormation2027(true);
        soundEngine.playFinaleChord();
        return;
      }

      progressRef.current = nextP;
      setProgress(nextP);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [open, isPlaying, formation2027, spotlights, onSetSpotlightStar, clearSpotlight]);

  // Compute live star statistics up to currentTs
  const { visibleCount, countA, countB } = useMemo(() => {
    let total = 0;
    let a = 0;
    for (let i = 0; i < sortedEntries.length; i++) {
      const e = sortedEntries[i];
      if (!formation2027 && e.time > currentTs) break;
      total += 1;
      if (e.who === 'A') a += 1;
    }
    return {
      visibleCount: total,
      countA: a,
      countB: total - a,
    };
  }, [sortedEntries, currentTs, formation2027]);

  // Soft pentatonic bell ticks between spotlights
  useEffect(() => {
    if (!open || !isPlaying || formation2027 || activeSpotlight || sortedEntries.length === 0) return;
    const bucket = Math.floor((visibleCount / sortedEntries.length) * 20);
    if (bucket > lastBellIdxRef.current && visibleCount > 0) {
      lastBellIdxRef.current = bucket;
      soundEngine.playPentatonicBell(bucket);
    }
  }, [open, isPlaying, formation2027, activeSpotlight, visibleCount, sortedEntries.length]);

  const jumpToSpotlight = useCallback(
    (moment: SpotlightMoment) => {
      setFormation2027(false);
      setIsPlaying(false);
      pauseStateRef.current = null;
      progressRef.current = moment.progress;
      setProgress(moment.progress);
      // Mark earlier spotlights visited so resuming Play glides cleanly forward
      const nextVisited = new Set<string>();
      for (const m of spotlights) {
        if (m.entry.time <= moment.entry.time) nextVisited.add(m.starId);
      }
      visitedSpotlightsRef.current = nextVisited;
      setActiveSpotlight(moment);
      setSpotlightHoldPct(0);
      onSetSpotlightStar(moment.starId);
      if (moment.kind === 'milestone') soundEngine.playChime();
      else soundEngine.playPentatonicBell(nextVisited.size);
    },
    [spotlights, onSetSpotlightStar]
  );

  const stepSpotlight = useCallback(
    (dir: -1 | 1) => {
      if (spotlights.length === 0) return;
      const curIdx = activeSpotlight
        ? spotlights.findIndex((m) => m.starId === activeSpotlight.starId)
        : -1;
      let targetIdx = 0;
      if (curIdx !== -1) {
        targetIdx = (curIdx + dir + spotlights.length) % spotlights.length;
      } else if (dir === 1) {
        const nextIdx = spotlights.findIndex((m) => m.progress > progressRef.current + 0.005);
        targetIdx = nextIdx !== -1 ? nextIdx : 0;
      } else {
        let prevIdx = spotlights.length - 1;
        for (let i = spotlights.length - 1; i >= 0; i--) {
          if (spotlights[i].progress < progressRef.current - 0.005) {
            prevIdx = i;
            break;
          }
        }
        targetIdx = prevIdx;
      }
      jumpToSpotlight(spotlights[targetIdx]);
    },
    [activeSpotlight, spotlights, jumpToSpotlight]
  );

  if (!open) return null;

  const currentDate = new Date(currentTs);
  const dateLabel = currentDate.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const moonInfo = getMoonPhaseInfo(currentDate);
  const activeSpanLabel =
    months.length > 1
      ? `${months[0].label} – ${months[months.length - 1].label}`
      : months[0]?.label || '2026';

  const activeSpotlightIndex = activeSpotlight
    ? spotlights.findIndex((m) => m.starId === activeSpotlight.starId)
    : -1;

  const toggleFormation = () => {
    const next = !formation2027;
    clearSpotlight();
    setFormation2027(next);
    if (next) {
      setIsPlaying(false);
      setProgress(1);
      progressRef.current = 1;
      soundEngine.playFinaleChord();
    } else {
      soundEngine.playChime();
    }
  };

  const togglePlay = () => {
    if (formation2027) {
      clearSpotlight();
      visitedSpotlightsRef.current.clear();
      setFormation2027(false);
      progressRef.current = 0;
      setProgress(0);
      lastBellIdxRef.current = -1;
      setIsPlaying(true);
      return;
    }
    if (!isPlaying && progress >= 0.99) {
      clearSpotlight();
      visitedSpotlightsRef.current.clear();
      progressRef.current = 0;
      setProgress(0);
      lastBellIdxRef.current = -1;
      setIsPlaying(true);
      return;
    }
    // If manually inspecting a spotlight while paused and pressing Play, resume moving forward
    if (!isPlaying && activeSpotlight && !pauseStateRef.current) {
      clearSpotlight();
    }
    setIsPlaying((p) => !p);
  };

  const handleScrub = (nextVal: number) => {
    setIsPlaying(false);
    setFormation2027(false);
    pauseStateRef.current = null;
    progressRef.current = nextVal;
    setProgress(nextVal);

    // Snap spotlight lock-on softly if scrubbing directly over a featured diamond
    const nearby = spotlights.find((m) => Math.abs(m.progress - nextVal) < 0.012) || null;
    if (nearby) {
      setActiveSpotlight(nearby);
      setSpotlightHoldPct(0);
      onSetSpotlightStar(nearby.starId);
    } else if (activeSpotlight) {
      clearSpotlight();
    }

    const nextVisited = new Set<string>();
    for (const m of spotlights) {
      if (m.progress <= nextVal) nextVisited.add(m.starId);
    }
    visitedSpotlightsRef.current = nextVisited;
  };

  return (
    <div
      data-testid="observatory-overlay"
      role="dialog"
      aria-label="2026 Sky Observatory and 2027 Constellation"
      className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between px-4 pt-18 pb-5 sm:px-8 sm:pt-20 sm:pb-7"
    >
      {/* Top Astronomical Readout */}
      <div className="mx-auto w-full max-w-lg text-center animate-stage-enter">
        <div className="font-mono-meta text-[10px] uppercase tracking-[0.26em] text-[#f0c169]/85">
          {formation2027
            ? 'constellation alignment · 2027'
            : `stars recap · ${activeSpanLabel}`}
        </div>

        <div className="mt-1.5 font-serif-display italic text-2xl sm:text-3xl text-[#f5f2fb]">
          {formation2027 ? (
            <>
              {sortedEntries.length} memories,{' '}
              <span className="text-[#f0c169]">aligned</span>.
            </>
          ) : (
            dateLabel
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f5f2fb]/58 tabular-nums">
          <span>
            {visibleCount} / {sortedEntries.length} stars
          </span>
          <span aria-hidden="true" className="text-[#f5f2fb]/28">
            &middot;
          </span>
          <span>
            {moonInfo.name} {moonInfo.illuminationPct}%
          </span>
        </div>
      </div>

      {/* Bottom Stack: Spotlight Feature Callout + Precision Instrument Deck */}
      <div className="mx-auto w-full max-w-lg space-y-2.5">
        {/* Highlighted Milestone / Real Message Spotlight Card */}
        {!formation2027 && activeSpotlight && (
          <div
            data-testid="spotlight-callout"
            className="pointer-events-auto relative overflow-hidden rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 backdrop-blur-xl animate-stage-enter"
            style={{
              borderColor:
                activeSpotlight.entry.who === 'A'
                  ? 'rgba(240,193,105,0.4)'
                  : 'rgba(221,130,145,0.4)',
              background:
                'linear-gradient(155deg, rgba(18,14,42,0.88) 0%, rgba(8,6,20,0.92) 100%)',
              boxShadow:
                activeSpotlight.entry.who === 'A'
                  ? '0 14px 36px rgba(5,4,13,0.68), 0 0 28px rgba(240,193,105,0.12)'
                  : '0 14px 36px rgba(5,4,13,0.68), 0 0 28px rgba(221,130,145,0.12)',
            }}
          >
            {/* Subtle top hairline showing spotlight pause timer during auto-playback */}
            {isPlaying && (
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[2px] bg-white/10"
              >
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${Math.round(spotlightHoldPct * 100)}%`,
                    background:
                      activeSpotlight.entry.who === 'A' ? '#f0c169' : '#dd8291',
                  }}
                />
              </div>
            )}

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-mono-meta text-[10px] uppercase tracking-[0.2em]">
                  <span
                    style={{
                      color:
                        activeSpotlight.entry.who === 'A' ? '#f0c169' : '#dd8291',
                    }}
                  >
                    &#10022; {activeSpotlight.badge}
                  </span>
                  {activeSpotlightIndex !== -1 && (
                    <span className="text-[#f5f2fb]/35 tabular-nums">
                      {activeSpotlightIndex + 1}/{spotlights.length}
                    </span>
                  )}
                </div>

                {activeSpotlight.entry.note ? (
                  <p className="mt-1.5 font-serif-display italic text-base sm:text-lg leading-snug text-[#f5f2fb]/95">
                    &ldquo;{activeSpotlight.entry.note}&rdquo;
                  </p>
                ) : (
                  <p className="mt-1.5 font-serif-display italic text-sm sm:text-base text-[#f5f2fb]/82">
                    Lit by {nameFor(activeSpotlight.entry.who)} under a{' '}
                    {getMoonPhaseInfo(new Date(activeSpotlight.entry.time)).name.toLowerCase()}.
                  </p>
                )}

                <div className="mt-2 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f5f2fb]/50">
                  {nameFor(activeSpotlight.entry.who)} &middot;{' '}
                  {new Date(activeSpotlight.entry.time).toLocaleDateString([], {
                    month: 'short',
                    day: 'numeric',
                  })}{' '}
                  &middot;{' '}
                  {new Date(activeSpotlight.entry.time).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isPlaying) {
                    clearSpotlight();
                  } else {
                    stepSpotlight(1);
                  }
                }}
                className="shrink-0 rounded-full border border-[#f5f2fb]/16 bg-[#f5f2fb]/[0.05] px-3 py-1.5 font-mono-meta text-[9px] uppercase tracking-[0.16em] text-[#f5f2fb]/75 hover:border-[#f0c169]/45 hover:text-[#f0c169] transition-colors cursor-pointer"
              >
                {isPlaying ? 'continue' : 'next ✦'}
              </button>
            </div>
          </div>
        )}

        {/* Precision Instrument Deck */}
        <div className="pointer-events-auto rounded-2xl glass-menu px-4 py-3.5 sm:px-5 sm:py-4 animate-stage-enter">
          {/* Interactive 2 · 0 · 2 · 7 Chapter Portal Bar while aligned in 2027 */}
          {formation2027 && onSelectChapter && (
            <div
              data-testid="constellation-chapter-bar"
              className="mb-3 pb-3 border-b border-[#f5f2fb]/[0.08] grid grid-cols-4 gap-1.5 sm:gap-2"
            >
              {CONSTELLATION_DOORS.map((door) => (
                <button
                  key={door.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectChapter(door.id);
                  }}
                  className="group min-h-[44px] rounded-xl border border-[#f5f2fb]/10 bg-[#080614]/55 px-2 py-1.5 text-center transition-all hover:border-[#f0c169]/45 hover:bg-[#130e2c]/80 cursor-pointer"
                >
                  <div
                    className="font-serif-display italic text-lg leading-none font-semibold"
                    style={{ color: door.accent }}
                  >
                    {door.digit}
                  </div>
                  <div className="mt-1 font-mono-meta text-[9px] uppercase tracking-[0.12em] text-[#f5f2fb]/65 group-hover:text-[#f5f2fb]">
                    {door.title}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Scrubbable Active-Month Timeline + Interactive Spotlight Diamond Pips */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause 2026 replay' : 'Play 2026 replay'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f0c169] text-[#05040d] transition-transform hover:brightness-105 active:scale-95 cursor-pointer"
            >
              {isPlaying ? (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                  <rect x="2" y="1.5" width="3" height="9" rx="0.8" />
                  <rect x="7" y="1.5" width="3" height="9" rx="0.8" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                  <path d="M3 1.5L10.5 6L3 10.5V1.5Z" />
                </svg>
              )}
            </button>

            <div className="min-w-0 flex-1">
              {/* Featured Milestone & Message Diamond Pips above Scrubber */}
              {spotlights.length > 0 && (
                <div
                  className="relative mb-1.5 h-3.5 w-full"
                  aria-label="Featured milestone and message stars"
                >
                  {spotlights.map((m) => {
                    const isCur = activeSpotlight?.starId === m.starId;
                    const isMilestone = m.kind === 'milestone';
                    const color = m.entry.who === 'A' ? '#f0c169' : '#dd8291';
                    return (
                      <button
                        key={m.starId}
                        type="button"
                        onClick={() => jumpToSpotlight(m)}
                        aria-label={`Highlight ${m.badge} by ${nameFor(m.entry.who)}`}
                        title={`${m.badge} — ${nameFor(m.entry.who)}`}
                        style={{ left: `${Math.max(1.5, Math.min(98.5, m.progress * 100))}%` }}
                        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center cursor-pointer group"
                      >
                        <span
                          className="block rotate-45 transition-transform duration-200 group-hover:scale-125"
                          style={{
                            width: isCur ? '8px' : isMilestone ? '6.5px' : '5px',
                            height: isCur ? '8px' : isMilestone ? '6.5px' : '5px',
                            backgroundColor: isCur || isMilestone ? color : 'rgba(245,242,251,0.55)',
                            boxShadow: isCur ? `0 0 8px ${color}` : 'none',
                            border: isMilestone ? 'none' : `1px solid ${color}`,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              <input
                type="range"
                min={0}
                max={1}
                step={0.0015}
                value={progress}
                aria-label="Scrub through 2026 night sky timeline"
                onChange={(e) => handleScrub(Number(e.target.value))}
                className="w-full accent-[#f0c169] cursor-pointer"
              />

              {/* Active Month Tick Labels (only months from when stars began, spaced cleanly without collision) */}
              <div
                data-testid="active-month-ticks"
                className="relative mt-1 h-3.5 w-full font-mono-meta text-[9px] tracking-[0.1em] text-[#f5f2fb]/46 select-none"
              >
                {(() => {
                  let lastLeftPct = -100;
                  return months.map((m, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === months.length - 1;
                    let leftPct = m.progress * 100;
                    if (!isFirst && leftPct - lastLeftPct < 14) {
                      leftPct = Math.min(96, lastLeftPct + 14);
                    }
                    lastLeftPct = leftPct;
                    return (
                      <span
                        key={`${m.year}-${m.month}`}
                        style={{
                          left: `${leftPct}%`,
                          transform: isFirst
                            ? 'translateX(0)'
                            : isLast && leftPct > 86
                            ? 'translateX(-100%)'
                            : 'translateX(-50%)',
                        }}
                        className="absolute top-0"
                      >
                        {months.length > 7 ? m.shortLabel : m.label}
                      </span>
                    );
                  });
                })()}
              </div>
            </div>
          </div>

          {/* Lower Controls Row */}
          <div className="mt-3 pt-2.5 border-t border-[#f5f2fb]/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 font-mono-meta text-[10px] tabular-nums">
              <span className="text-[#f0c169]">
                {config.couple.nameA} {countA}
              </span>
              <span className="text-[#dd8291]">
                {config.couple.nameB} {countB}
              </span>
              {spotlights.length > 0 && !formation2027 && (
                <div className="ml-1 inline-flex items-center gap-1 border-l border-[#f5f2fb]/12 pl-2.5">
                  <button
                    type="button"
                    onClick={() => stepSpotlight(-1)}
                    aria-label="Previous highlighted star"
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[#f5f2fb]/60 hover:bg-[#f5f2fb]/10 hover:text-[#f0c169] transition-colors cursor-pointer"
                  >
                    &lsaquo;
                  </button>
                  <button
                    type="button"
                    onClick={() => stepSpotlight(1)}
                    aria-label="Next highlighted star"
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[#f5f2fb]/60 hover:bg-[#f5f2fb]/10 hover:text-[#f0c169] transition-colors cursor-pointer"
                  >
                    &rsaquo;
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!formation2027 && (
                <button
                  type="button"
                  data-testid="recap-speed-btn"
                  onClick={() => {
                    const nextSpeed: 1 | 2 | 4 = speed === 1 ? 2 : speed === 2 ? 4 : 1;
                    setSpeed(nextSpeed);
                    soundEngine.playChime();
                  }}
                  aria-label={`Playback speed ${speed}x, tap to change`}
                  className={`min-h-[34px] min-w-[44px] rounded-full border px-2.5 py-1 font-mono-meta text-[10px] uppercase tracking-[0.12em] tabular-nums transition-colors cursor-pointer ${
                    speed > 1
                      ? 'border-[#f0c169]/55 bg-[#f0c169]/14 text-[#f0c169]'
                      : 'border-[#f5f2fb]/16 bg-[#f5f2fb]/[0.04] text-[#f5f2fb]/78 hover:border-[#f0c169]/45 hover:text-[#f0c169]'
                  }`}
                >
                  {speed}&times;
                </button>
              )}

              <button
                type="button"
                data-testid="toggle-form-2027-btn"
                onClick={toggleFormation}
                className={`min-h-[34px] rounded-full border px-3.5 py-1 font-mono-meta text-[10px] uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                  formation2027
                    ? 'border-[#f0c169]/60 bg-[#f0c169]/18 text-[#f0c169]'
                    : 'border-[#f5f2fb]/16 bg-[#f5f2fb]/[0.04] text-[#f5f2fb]/82 hover:border-[#f0c169]/45 hover:text-[#f0c169]'
                }`}
              >
                &#10022; {formation2027 ? 'Release sky' : 'Form 2027'}
              </button>

              <button
                type="button"
                onClick={onExportSky}
                className="hidden sm:inline-flex min-h-[34px] items-center rounded-full border border-[#f5f2fb]/14 bg-[#f5f2fb]/[0.03] px-3 py-1 font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[#f5f2fb]/70 hover:text-[#f5f2fb] transition-colors cursor-pointer"
              >
                Save PNG
              </button>

              <button
                type="button"
                data-testid="close-observatory-btn"
                onClick={() => {
                  soundEngine.playChime();
                  onClose();
                }}
                className="min-h-[34px] rounded-full border border-[#f5f2fb]/16 bg-[#f5f2fb]/[0.05] px-3.5 py-1 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f5f2fb]/85 hover:bg-[#f5f2fb]/12 transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
