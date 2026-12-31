import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCapsuleConfig } from '../context/CapsuleConfigContext';
import type { FirstStar2027, Identity, WishEntry } from '../types';
import { OrigamiCraneSvg } from './OurSkyMotifs';
import { soundEngine } from '../utils/soundEngine';
import {
  downloadKeepsakePostcard,
  summarizeKeepsake,
  type KeepsakeInput,
} from '../utils/keepsakeCard';

interface SongLetterChapterProps {
  identity: Identity | null;
  firstStar2027: FirstStar2027 | null;
  wishes: WishEntry[];
  keepsakeInput: KeepsakeInput;
  onLightFirstStar: (who: Identity, note: string) => Promise<void>;
  onAddWish: (text: string, who: Identity) => void;
  onDeleteWish: (id: string) => void;
  onKeepsakeSaved?: () => void;
  onRequireIdentity: () => void;
  onLaunchSpark: (fromX: number, fromY: number, color: string) => void;
  onCelebrationWave?: (fromX: number, fromY: number, primaryColor: string) => void;
  onBurst: (x: number, y: number, color: string, count?: number) => void;
}

const RADIAL_BAR_COUNT = 32;

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const SongLetterChapter: React.FC<SongLetterChapterProps> = ({
  identity,
  firstStar2027,
  wishes,
  keepsakeInput,
  onLightFirstStar,
  onAddWish,
  onDeleteWish,
  onKeepsakeSaved,
  onRequireIdentity,
  onLaunchSpark,
  onCelebrationWave,
  onBurst,
}) => {
  const { config, resolveMediaUrl, nameFor } = useCapsuleConfig();
  const resolvedAudioSrc = resolveMediaUrl(config.music.mp3Path);
  const keepsakeSummary = useMemo(() => summarizeKeepsake(keepsakeInput), [keepsakeInput]);

  // ---- Vinyl Turntable State ----
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaSourceCreatedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [audioAvailable, setAudioAvailable] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(config.music.fallbackDurationSec);
  const [muted, setMuted] = useState(false);
  const [radialBars, setRadialBars] = useState<number[]>(() =>
    new Array(RADIAL_BAR_COUNT).fill(10)
  );

  // Reload audio cleanly when user attaches or swaps a local MP3 in Curator Studio
  useEffect(() => {
    setAudioAvailable(true);
    setCurrentTime(0);
    setDuration(config.music.fallbackDurationSec);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.load();
    }
    setIsPlaying(false);
  }, [resolvedAudioSrc, config.music.fallbackDurationSec]);

  // ---- Origami Letter + 3D Flap + Starlight Ink Decoder State ----
  const [openingFlap, setOpeningFlap] = useState(false);
  const [letterOpen, setLetterOpen] = useState(false);
  const [letterUnfolded, setLetterUnfolded] = useState(false);
  const [psVisible, setPsVisible] = useState(false);
  const [lensPos, setLensPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  // ---- First 2027 Star + Shared Midnight Wishes State ----
  const [wishNote, setWishNote] = useState('');
  const [launching, setLaunching] = useState(false);
  const starBtnRef = useRef<HTMLButtonElement | null>(null);
  const [sharedWishDraft, setSharedWishDraft] = useState('');
  const [sharedWishError, setSharedWishError] = useState('');
  const wishSubmitBtnRef = useRef<HTMLButtonElement | null>(null);

  // Start / stop synthesized nocturnal vinyl when playing without an MP3
  useEffect(() => {
    if (isPlaying && !audioAvailable) {
      soundEngine.startAmbientVinyl(muted);
      return () => {
        soundEngine.stopAmbientVinyl();
      };
    }
    soundEngine.stopAmbientVinyl();
    return undefined;
  }, [isPlaying, audioAvailable, muted]);

  // Audio radial visualizer + playback timer loop
  useEffect(() => {
    if (!isPlaying) {
      setRadialBars(new Array(RADIAL_BAR_COUNT).fill(10));
      return;
    }

    let rafId = 0;
    let lastTick = performance.now();
    let lastUiUpdate = 0;
    const freqData = analyserRef.current
      ? new Uint8Array(analyserRef.current.frequencyBinCount)
      : null;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - lastUiUpdate < 60) return;
      lastUiUpdate = now;

      const dt = (now - lastTick) / 1000;
      lastTick = now;

      if (!audioAvailable) {
        setCurrentTime((prev) => {
          const next = prev + dt;
          return next >= duration ? 0 : next;
        });
      }

      if (audioAvailable && analyserRef.current && freqData) {
        analyserRef.current.getByteFrequencyData(freqData);
        const nextBars: number[] = [];
        const step = Math.max(1, Math.floor(freqData.length / RADIAL_BAR_COUNT));
        for (let i = 0; i < RADIAL_BAR_COUNT; i++) {
          const v = freqData[(i * step) % freqData.length] || 0;
          nextBars.push(10 + Math.round((v / 255) * 86));
        }
        setRadialBars(nextBars);
      } else {
        const synthSpectrum = soundEngine.getAmbientVinylSpectrum(RADIAL_BAR_COUNT);
        if (synthSpectrum && synthSpectrum.some((v) => v > 12)) {
          setRadialBars(synthSpectrum);
        } else {
          // Gentle harmonic wave when muted or audio context suspended
          const t = now / 390;
          const nextBars = Array.from({ length: RADIAL_BAR_COUNT }, (_, i) => {
            const wave = Math.sin(t + i * 0.42) * 0.5 + 0.5;
            const wave2 = Math.cos(t * 0.65 - i * 0.28) * 0.5 + 0.5;
            return Math.round(14 + wave * wave2 * 62);
          });
          setRadialBars(nextBars);
        }
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, audioAvailable, duration]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      soundEngine.stopAmbientVinyl();
    };
  }, []);

  const connectAnalyser = () => {
    if (mediaSourceCreatedRef.current || !audioRef.current) return;
    const ac = soundEngine.ensureContext();
    if (!ac) return;
    try {
      const source = ac.createMediaElementSource(audioRef.current);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      analyser.connect(ac.destination);
      analyserRef.current = analyser;
      mediaSourceCreatedRef.current = true;
    } catch {
      // Fallback safely if media element already bound
    }
  };

  const togglePlay = async () => {
    if (!audioAvailable) {
      setIsPlaying((prev) => !prev);
      soundEngine.playChime();
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      connectAnalyser();
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        // Audio asset not placed yet or blocked — seamlessly switch to generative nocturnal vinyl
        setAudioAvailable(false);
        setIsPlaying(true);
      }
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setCurrentTime(val);
    if (audioAvailable && audioRef.current) {
      audioRef.current.currentTime = val;
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) audioRef.current.muted = next;
    soundEngine.setAmbientVinylMuted(next);
  };

  const handleUnsealLetter = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (openingFlap) return;
    const rect = e.currentTarget.getBoundingClientRect();
    onBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, '#f0c169', 26);
    soundEngine.playPaperWhoosh();

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setLetterOpen(true);
      setLetterUnfolded(true);
      return;
    }

    setOpeningFlap(true);
    window.setTimeout(() => {
      setLetterOpen(true);
      setOpeningFlap(false);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setLetterUnfolded(true));
      });
    }, 340);
  };

  const handleRefoldLetter = () => {
    soundEngine.playPaperWhoosh();
    setLetterUnfolded(false);
    window.setTimeout(() => {
      setLetterOpen(false);
      setPsVisible(false);
      setLensPos((p) => ({ ...p, active: false }));
    }, 320);
  };

  const handleTogglePS = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!psVisible) {
      onBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, '#dd8291', 18);
      soundEngine.playChime();
    }
    setPsVisible((prev) => !prev);
  };

  const handleLensMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setLensPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  const fireCelebration = (fromX: number, fromY: number, color: string) => {
    if (onCelebrationWave) {
      onCelebrationWave(fromX, fromY, color);
    } else {
      onLaunchSpark(fromX, fromY, color);
    }
  };

  const handleLightStar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identity) {
      onRequireIdentity();
      return;
    }
    if (launching) return;
    setLaunching(true);

    const color = identity === 'B' ? '#dd8291' : '#f0c169';
    const rect = starBtnRef.current?.getBoundingClientRect();
    const fromX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const fromY = rect ? rect.top + rect.height / 2 : window.innerHeight * 0.7;

    fireCelebration(fromX, fromY, color);
    soundEngine.playFinaleChord();
    await onLightFirstStar(identity, wishNote);
    setWishNote('');
    setLaunching(false);
  };

  const handleReplaySpark = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const color = firstStar2027?.who === 'B' ? '#dd8291' : '#f0c169';
    fireCelebration(rect.left + rect.width / 2, rect.top + rect.height / 2, color);
    soundEngine.playFinaleChord();
  };

  const handleSubmitSharedWish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!identity) {
      onRequireIdentity();
      return;
    }
    const trimmed = sharedWishDraft.trim();
    if (!trimmed) {
      setSharedWishError('Write a wish or midnight note first.');
      return;
    }
    setSharedWishError('');
    const color = identity === 'B' ? '#dd8291' : '#f0c169';
    const rect = wishSubmitBtnRef.current?.getBoundingClientRect();
    if (rect) {
      onLaunchSpark(rect.left + rect.width / 2, rect.top + rect.height / 2, color);
    }
    soundEngine.playChime();
    onAddWish(trimmed, identity);
    setSharedWishDraft('');
  };

  return (
    <main
      data-testid="chapter-letter"
      className="relative z-10 mx-auto w-full max-w-2xl px-4 pt-24 pb-20 sm:px-8 sm:pt-24 space-y-8"
    >
      {/* Hidden local audio element */}
      <audio
        ref={audioRef}
        src={resolvedAudioSrc}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => setIsPlaying(false)}
        onError={() => setAudioAvailable(false)}
      />

      {/* Chapter Header */}
      <header className="text-center animate-stage-enter">
        <div className="font-mono-meta text-[11px] uppercase tracking-[0.24em] text-[#dd8291]/85">
          chapter 7 · song, letter &amp; first star
        </div>
        <h1 className="mt-3 font-serif-display text-3xl sm:text-5xl font-medium leading-tight text-[#f5f2fb]">
          Press play, then <span className="italic font-semibold text-[#f0c169]">unseal</span>.
        </h1>
      </header>

      {/* SECTION 1: INTERACTIVE VINYL TURNTABLE DECK + RADIAL GROOVE OSCILLOSCOPE */}
      <section
        aria-label="Vinyl music player"
        className="glass-card rounded-2xl p-5 sm:p-8 animate-stage-enter"
      >
        <div className="flex flex-col sm:flex-row items-center gap-7">
          {/* Machined Matte Turntable Plinth + Radial Groove Oscilloscope + Counterweighted Tonearm */}
          <div className="vinyl-plinth relative flex h-64 w-64 shrink-0 items-center justify-center rounded-xl border border-[#f5f2fb]/12 p-3">
            {/* Corner hardware screws & 33 1/3 RPM indicator */}
            <span aria-hidden="true" className="absolute top-2.5 left-2.5 h-1.5 w-1.5 rounded-full bg-[#f5f2fb]/18" />
            <span aria-hidden="true" className="absolute bottom-2.5 left-2.5 font-mono-meta text-[8px] uppercase tracking-[0.18em] text-[#f5f2fb]/38">
              33&#8531; rpm
            </span>
            <span
              aria-hidden="true"
              className={`absolute bottom-2.5 right-3 h-1.5 w-1.5 rounded-full transition-colors duration-300 ${
                isPlaying
                  ? 'bg-[#f0c169] shadow-[0_0_6px_rgba(240,193,105,0.7)]'
                  : 'bg-[#f5f2fb]/16'
              }`}
            />

            {/* Precision 32-Tick Radial Groove Oscilloscope orbiting the Platter */}
            <svg
              aria-hidden="true"
              data-testid="radial-oscilloscope"
              viewBox="0 0 240 240"
              className="pointer-events-none absolute inset-0 m-auto h-[236px] w-[236px]"
            >
              <circle
                cx="120"
                cy="120"
                r="98"
                fill="none"
                stroke="rgba(245,242,251,0.1)"
                strokeWidth="0.7"
                strokeDasharray="2 4"
              />
              {radialBars.map((val, i) => {
                const angle = (i / RADIAL_BAR_COUNT) * Math.PI * 2 - Math.PI / 2;
                const innerR = 99;
                const len = isPlaying ? 3 + (val / 100) * 14 : 3.2;
                const outerR = innerR + len;
                const x1 = 120 + Math.cos(angle) * innerR;
                const y1 = 120 + Math.sin(angle) * innerR;
                const x2 = 120 + Math.cos(angle) * outerR;
                const y2 = 120 + Math.sin(angle) * outerR;
                const isGold = i % 2 === 0;
                return (
                  <line
                    key={i}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isGold ? '#f0c169' : '#dd8291'}
                    strokeOpacity={isPlaying ? 0.72 : 0.2}
                    strokeWidth={isPlaying ? '1.7' : '1.1'}
                    strokeLinecap="round"
                  />
                );
              })}
            </svg>

            {/* Vinyl Record */}
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause vinyl record' : 'Play vinyl record'}
              className={`relative z-10 h-46 w-46 rounded-full vinyl-disc flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f0c169] ${
                isPlaying ? 'vinyl-spinning' : 'vinyl-paused'
              }`}
            >
              <div className="pointer-events-none absolute inset-0 rounded-full vinyl-sheen" />
              {/* Center Label */}
              <div className="relative z-10 flex h-20 w-20 flex-col items-center justify-center rounded-full border border-[#f5f2fb]/25 bg-gradient-to-br from-[#2b2048] via-[#1b1433] to-[#120d24] px-2 text-center shadow-inner">
                <span className="font-mono-meta text-[7px] uppercase tracking-[0.14em] text-[#f0c169]">
                  {config.music.sideLabel}
                </span>
                <span className="mt-0.5 w-full truncate font-serif-display italic text-[9px] text-[#f5f2fb]">
                  {config.music.title}
                </span>
                <span className="mt-1 h-2 w-2 rounded-full bg-[#05040d] border border-[#f5f2fb]/25" />
              </div>
            </button>

            {/* Artisanal Pivoting Tonearm with Counterweight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 right-0 z-20 origin-[28px_22px] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: isPlaying ? 'rotate(14deg)' : 'rotate(-6deg)' }}
            >
              <svg width="56" height="146" viewBox="0 0 56 146" fill="none">
                <rect x="23" y="2" width="10" height="9" rx="2.5" fill="#2c2448" stroke="rgba(245,242,251,0.28)" strokeWidth="1" />
                <circle cx="28" cy="22" r="12" fill="#1d1836" stroke="rgba(245,242,251,0.32)" strokeWidth="1.5" />
                <circle cx="28" cy="22" r="6.5" fill="#120d26" stroke="rgba(240,193,105,0.45)" strokeWidth="1" />
                <circle cx="28" cy="22" r="3.2" fill="#f0c169" />
                <path
                  d="M28 29 L26 98 L15 120"
                  stroke="#dcd6ec"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect
                  x="9"
                  y="116"
                  width="10"
                  height="16"
                  rx="2.5"
                  transform="rotate(24 14 124)"
                  fill="#f0c169"
                />
              </svg>
            </div>
          </div>

          {/* Track Metadata + Controls */}
          <div className="min-w-0 flex-1 w-full text-center sm:text-left">
            <div className="font-mono-meta text-[10px] uppercase tracking-[0.2em] text-[#f0c169]/85">
              {config.music.sideLabel}
            </div>
            <h2 className="mt-1.5 font-serif-display italic text-2xl font-medium text-[#f5f2fb] truncate">
              {config.music.title}
            </h2>
            <div className="mt-0.5 text-sm text-[#f5f2fb]/60 truncate">{config.music.artist}</div>

            {/* Scrubber */}
            <div className="mt-5">
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.5}
                value={Math.min(currentTime, duration)}
                onChange={handleSeek}
                aria-label="Seek song position"
                className="w-full accent-[#f0c169] cursor-pointer"
              />
              <div className="mt-1 flex justify-between font-mono-meta text-[11px] text-[#f5f2fb]/50">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Play / Nocturnal Vinyl & Mute Controls */}
            <div className="mt-4 flex items-center justify-center sm:justify-start gap-2.5">
              <button
                type="button"
                data-testid="vinyl-play-btn"
                onClick={togglePlay}
                className="min-h-[44px] rounded-full bg-[#f0c169] px-6 py-2 text-sm font-semibold text-[#05040d] transition-transform hover:brightness-105 active:scale-95 cursor-pointer"
              >
                {isPlaying ? 'Pause' : audioAvailable ? 'Play record' : 'Play nocturnal vinyl'}
              </button>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="glass-pill min-h-[44px] rounded-full px-4 font-mono-meta text-[11px] uppercase tracking-wider text-[#f5f2fb]/75 hover:text-[#f5f2fb] cursor-pointer"
              >
                {muted ? 'Muted' : 'Audio'}
              </button>
            </div>

            {!audioAvailable && (
              <p className="mt-3 font-mono-meta text-[10px] tracking-wide text-[#f5f2fb]/45">
                generative nocturnal vinyl · drop mp3 at {config.music.mp3Path}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 2: 3D HINGED ENVELOPE + ARCHITECTURAL UNFOLDING LETTER + STARLIGHT INK DECODER */}
      <section aria-label="2027 letter">
        {!letterOpen ? (
          <div className="group relative overflow-hidden glass-card rounded-2xl p-8 sm:p-11 text-center animate-stage-enter perspective-1200">
            {/* Static lower envelope fold seams */}
            <svg
              aria-hidden="true"
              viewBox="0 0 600 320"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <path
                d="M0 320 L235 170 M600 320 L365 170"
                fill="none"
                stroke="rgba(245,242,251,0.08)"
                strokeWidth="1"
              />
            </svg>

            {/* 3D Hinged Top Triangular Envelope Flap */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[62%] origin-top transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: openingFlap ? 'rotateX(165deg)' : 'rotateX(0deg)',
                transformStyle: 'preserve-3d',
              }}
            >
              <svg
                viewBox="0 0 600 200"
                preserveAspectRatio="none"
                className="h-full w-full"
              >
                <path
                  d="M0 0 L300 185 L600 0 Z"
                  fill="rgba(245,242,251,0.032)"
                  stroke="rgba(240,193,105,0.18)"
                  strokeWidth="1.1"
                />
              </svg>
            </div>

            {/* Sealed Envelope Visual */}
            <div
              className={`relative z-10 mx-auto flex max-w-xs flex-col items-center transition-opacity duration-250 ${
                openingFlap ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <div className="mb-4">
                <OrigamiCraneSvg className="h-6 w-8 text-[#dd8291]/82" color="currentColor" />
              </div>

              <div className="font-mono-meta text-[10px] uppercase tracking-[0.26em] text-[#f5f2fb]/48">
                sealed envelope · 2027
              </div>

              <p className="mt-3 font-serif-display italic text-xl text-[#f5f2fb]/90">
                A letter tucked away for the new year.
              </p>

              <button
                type="button"
                data-testid="unseal-letter-btn"
                onClick={handleUnsealLetter}
                className="mt-7 flex h-20 w-20 flex-col items-center justify-center rounded-full border border-[#f0c169]/42 bg-gradient-to-br from-[#201838] to-[#0b0818] text-[#f0c169] shadow-[0_12px_28px_rgba(5,4,13,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all duration-200 hover:border-[#f0c169]/75 active:scale-[0.97] cursor-pointer"
                aria-label="Unseal 2027 letter"
              >
                <span className="text-xl leading-none" aria-hidden="true">
                  &#10022;
                </span>
                <span className="mt-1 font-mono-meta text-[9px] uppercase tracking-[0.18em]">
                  2027
                </span>
              </button>

              <span className="mt-3.5 font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/40">
                tap the seal to open
              </span>
            </div>
          </div>
        ) : (
          <article
            data-testid="unfolded-letter"
            className={`origami-sheet paper-crease glass-card rounded-2xl px-6 py-8 sm:px-10 sm:py-11 ${
              letterUnfolded ? 'origami-unfolded' : 'origami-folded'
            }`}
          >
            <div className="font-mono-meta text-[10px] uppercase tracking-[0.22em] text-[#f0c169]/80">
              {config.letter.eyebrow}
            </div>

            <h2 className="mt-4 font-serif-display italic text-2xl sm:text-3xl font-medium text-[#f5f2fb]">
              {config.letter.salutation}
            </h2>

            <div className="mt-6 space-y-5 font-serif-display text-base sm:text-[17px] leading-[1.82] text-[#f5f2fb]/86">
              {config.letter.paragraphs.map((para, idx) => (
                <p
                  key={idx}
                  className={idx === 0 && /^[A-Za-z]/.test(para.trim()) ? 'letter-dropcap' : undefined}
                >
                  {para}
                </p>
              ))}
            </div>

            <div className="mt-8 border-t border-[#f5f2fb]/10 pt-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <div className="font-serif-display italic text-base text-[#f5f2fb]/65">
                    {config.letter.closing}
                  </div>
                  <div className="mt-1 font-serif-display italic text-2xl font-medium text-[#f0c169]">
                    {config.letter.signature}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRefoldLetter}
                  className="font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f5f2fb]/42 hover:text-[#f5f2fb]/78 transition-colors cursor-pointer py-1"
                >
                  refold envelope
                </button>
              </div>

              {/* Starlight Invisible-Ink Decoder Zone */}
              <div className="mt-5">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    data-testid="secret-ps-trigger"
                    aria-label="Reveal hidden postscript"
                    aria-expanded={psVisible}
                    onClick={handleTogglePS}
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono-meta text-[10px] uppercase tracking-[0.18em] transition-all cursor-pointer ${
                      psVisible
                        ? 'border-[#f0c169]/50 bg-[#f0c169]/12 text-[#f0c169]'
                        : 'border-[#f5f2fb]/14 bg-[#f5f2fb]/[0.03] text-[#f5f2fb]/55 hover:border-[#f0c169]/38 hover:text-[#f0c169]'
                    }`}
                  >
                    <span aria-hidden="true">&#10022;</span>
                    <span>{psVisible ? 'starlight ink illuminated' : 'inspect under starlight'}</span>
                  </button>
                  <span className="hidden sm:inline font-mono-meta text-[9px] uppercase tracking-[0.18em] text-[#f5f2fb]/32">
                    invisible ink margin
                  </span>
                </div>

                {/* Interactive Starlight Loupe Paper Margin */}
                <div
                  onPointerMove={handleLensMove}
                  onPointerLeave={() => setLensPos((p) => ({ ...p, active: false }))}
                  className="relative mt-3 overflow-hidden rounded-xl border border-[#f5f2fb]/12 bg-[#080614]/55 px-4 py-3.5 select-none"
                >
                  {/* Base faint watermark prompt when not locked open */}
                  <div
                    className={`font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/28 transition-opacity duration-300 ${
                      psVisible ? 'opacity-0' : 'opacity-100'
                    }`}
                  >
                    &#10022; pass cursor across paper or tap inspect under starlight
                  </div>

                  {/* Interactive Hover Starlight Loupe Layer (reveals invisible ink inside a 96px gold circle) */}
                  {!psVisible && lensPos.active && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center px-4 py-3.5"
                      style={{
                        background: `radial-gradient(circle 96px at ${lensPos.x}px ${lensPos.y}px, rgba(240,193,105,0.16), rgba(221,130,145,0.06) 58%, transparent 80%)`,
                        WebkitMaskImage: `radial-gradient(circle 94px at ${lensPos.x}px ${lensPos.y}px, #000 45%, transparent 100%)`,
                        maskImage: `radial-gradient(circle 94px at ${lensPos.x}px ${lensPos.y}px, #000 45%, transparent 100%)`,
                      }}
                    >
                      <p className="font-serif-display italic text-sm text-[#f0c169]">
                        <span className="mr-2 font-mono-meta text-[10px] not-italic uppercase tracking-[0.18em] text-[#dd8291]">
                          p.s.
                        </span>
                        {config.letter.secretPS}
                      </p>
                    </div>
                  )}

                  {/* Fully Illuminated P.S. when locked open */}
                  {psVisible && (
                    <div
                      data-testid="secret-ps-note"
                      className="absolute inset-0 flex items-center bg-gradient-to-r from-[#f0c169]/[0.08] via-[#dd8291]/[0.06] to-transparent px-4 py-3.5 animate-stage-enter"
                    >
                      <p className="font-serif-display italic text-sm text-[#f5f2fb]/92">
                        <span className="mr-2 font-mono-meta text-[10px] not-italic uppercase tracking-[0.18em] text-[#f0c169]">
                          p.s.
                        </span>
                        {config.letter.secretPS}
                      </p>
                    </div>
                  )}

                  {/* Invisible spacer so height never collapses when switching states */}
                  <p aria-hidden="true" className="invisible mt-1 font-serif-display italic text-sm">
                    p.s. {config.letter.secretPS}
                  </p>
                </div>
              </div>
            </div>
          </article>
        )}
      </section>

      {/* SECTION 3: FIRST 2027 STAR */}
      <section
        aria-labelledby="first-star-heading"
        data-testid="first-star-section"
        className="glass-card-luminous rounded-2xl p-6 sm:p-9 text-center"
      >
        <div className="font-mono-meta text-[10px] uppercase tracking-[0.26em] text-[#f0c169]/85">
          first star · 2027
        </div>

        <h2
          id="first-star-heading"
          className="mt-2.5 font-serif-display italic text-2xl sm:text-3xl font-medium text-[#f5f2fb]"
        >
          Our First 2027 Star
        </h2>

        {!firstStar2027 ? (
          <form onSubmit={handleLightStar} className="mx-auto mt-5 max-w-md space-y-4">
            <p className="text-sm leading-relaxed text-[#f5f2fb]/58">
              Send the first star of 2027 into the sky above us.
            </p>

            <input
              type="text"
              value={wishNote}
              onChange={(e) => setWishNote(e.target.value)}
              maxLength={140}
              aria-label="A wish or note for 2027"
              placeholder="a wish or note for 2027 (optional)"
              className="w-full min-h-[46px] rounded-xl border border-[#f5f2fb]/16 bg-[#070512]/70 px-4 py-2.5 text-sm text-[#f5f2fb] placeholder:text-[#f5f2fb]/34 focus:border-[#f0c169]/50 focus:outline-none"
            />

            <button
              ref={starBtnRef}
              type="submit"
              disabled={launching}
              data-testid="light-first-star-btn"
              className="w-full min-h-[50px] rounded-full bg-[#f0c169] px-7 py-3 text-sm sm:text-[15px] font-semibold text-[#05040d] shadow-[0_8px_26px_rgba(240,193,105,0.22)] transition-all duration-200 hover:brightness-105 active:scale-[0.985] disabled:opacity-60 cursor-pointer"
            >
              &#10022; Light our first 2027 star
            </button>
          </form>
        ) : (
          <div data-testid="lit-first-star-badge" className="mx-auto mt-5 max-w-md">
            <div className="inline-flex items-center gap-2 font-mono-meta text-xs uppercase tracking-[0.16em] text-[#f0c169]">
              <span aria-hidden="true">&#10022;</span>
              <span>Lit by {nameFor(firstStar2027.who)}</span>
            </div>

            <div className="mt-1.5 font-mono-meta text-[11px] text-[#f5f2fb]/55">
              {new Date(firstStar2027.time).toLocaleDateString([], {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}{' '}
              ·{' '}
              {new Date(firstStar2027.time).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })}
            </div>

            {firstStar2027.note && (
              <p className="mt-4 font-serif-display italic text-lg text-[#f5f2fb]/92">
                &ldquo;{firstStar2027.note}&rdquo;
              </p>
            )}

            <button
              type="button"
              onClick={handleReplaySpark}
              className="mt-6 min-h-[44px] rounded-full border border-[#f5f2fb]/20 bg-[#f5f2fb]/[0.06] px-6 py-2 font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[#f0c169] hover:border-[#f0c169]/50 hover:bg-[#f0c169]/12 transition-colors cursor-pointer"
            >
              &#10022; Replay spark
            </button>
          </div>
        )}
      </section>

      {/* SECTION 4: SHARED 2027 MIDNIGHT WISHES (LIVE FIREBASE SYNC) */}
      <section
        aria-labelledby="midnight-wishes-heading"
        data-testid="midnight-wishes-section"
        className="glass-card rounded-2xl p-6 sm:p-8"
      >
        <div className="text-center">
          <div className="font-mono-meta text-[10px] uppercase tracking-[0.26em] text-[#dd8291]/85">
            midnight wishes · synced live
          </div>
          <h2
            id="midnight-wishes-heading"
            className="mt-2 font-serif-display italic text-2xl sm:text-3xl font-medium text-[#f5f2fb]"
          >
            Leave a Wish for 2027
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm leading-relaxed text-[#f5f2fb]/58">
            Write your own wish, promise, or midnight reply to tuck into 2027 — it saves live for both of us.
          </p>
        </div>

        {wishes.length > 0 && (
          <div data-testid="midnight-wishes-list" className="mt-6 space-y-2.5">
            {wishes.map((wish) => {
              const isGold = wish.who === 'A';
              const accent = isGold ? '#f0c169' : '#dd8291';
              return (
                <div
                  key={wish.id}
                  className="rounded-xl border border-[#f5f2fb]/10 bg-[#080614]/60 px-4 py-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-mono-meta text-[10px] uppercase tracking-[0.14em]">
                      <span style={{ color: accent }}>&#10022; {nameFor(wish.who)}</span>
                      <span className="text-[#f5f2fb]/35">
                        {new Date(wish.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                    <p className="mt-1.5 font-serif-display italic text-sm sm:text-base text-[#f5f2fb]/90 leading-relaxed">
                      &ldquo;{wish.text}&rdquo;
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete wish "${wish.text}"`}
                    onClick={() => onDeleteWish(wish.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#f5f2fb]/35 hover:bg-white/5 hover:text-[#dd8291] transition-colors cursor-pointer"
                  >
                    &times;
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={handleSubmitSharedWish} className="mt-5 space-y-2.5">
          {sharedWishError && (
            <div className="text-center font-mono-meta text-[11px] text-[#dd8291]">
              {sharedWishError}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={sharedWishDraft}
              onChange={(e) => {
                setSharedWishDraft(e.target.value);
                if (sharedWishError) setSharedWishError('');
              }}
              maxLength={180}
              aria-label="Write your own 2027 wish"
              placeholder={
                identity
                  ? `write a 2027 wish as ${nameFor(identity)}...`
                  : 'write a wish or note for 2027...'
              }
              className="min-w-0 flex-1 min-h-[46px] rounded-xl border border-[#f5f2fb]/16 bg-[#070512]/70 px-4 py-2.5 text-sm text-[#f5f2fb] placeholder:text-[#f5f2fb]/34 focus:border-[#dd8291]/55 focus:outline-none"
            />
            <button
              ref={wishSubmitBtnRef}
              type="submit"
              data-testid="add-midnight-wish-btn"
              className="min-h-[46px] shrink-0 rounded-xl border border-[#dd8291]/45 bg-[#dd8291]/16 px-5 py-2.5 font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[#dd8291] hover:border-[#dd8291]/75 hover:bg-[#dd8291]/24 transition-colors cursor-pointer"
            >
              &#10022; Seal wish
            </button>
          </div>
        </form>
      </section>

      {/* SECTION 5: TONIGHT'S KEEPSAKE POSTCARD (ONE-TAP PHONE-READY PNG) */}
      <section
        aria-labelledby="keepsake-heading"
        data-testid="keepsake-postcard-section"
        className="glass-card-luminous rounded-2xl p-6 sm:p-8 text-center"
      >
        <div className="font-mono-meta text-[10px] uppercase tracking-[0.26em] text-[#f0c169]/85">
          midnight keepsake · jan 1, 2027
        </div>
        <h2
          id="keepsake-heading"
          className="mt-2 font-serif-display italic text-2xl sm:text-3xl font-medium text-[#f5f2fb]"
        >
          Save Tonight&rsquo;s Postcard
        </h2>
        <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm leading-relaxed text-[#f5f2fb]/58">
          Export a high-resolution keepsake card of tonight&rsquo;s sky, your stamped memory, first 2027 star, and wishes to keep on your phone.
        </p>

        {/* Crisp miniature broadsheet preview */}
        <div className="mx-auto mt-6 max-w-sm rounded-xl border border-[#f0c169]/24 bg-gradient-to-b from-[#100c24]/92 via-[#090717]/95 to-[#05040d]/95 p-5 text-center shadow-[0_18px_46px_rgba(5,4,13,0.72)]">
          <div className="font-mono-meta text-[9px] uppercase tracking-[0.22em] text-[#f0c169]/80">
            our sky · jan 1, 2027
          </div>
          <div className="mt-1.5 font-serif-display italic text-xl text-[#f5f2fb]">
            {keepsakeInput.nameA} &amp; {keepsakeInput.nameB}
          </div>

          <div className="mt-3.5 border-y border-[#f5f2fb]/10 py-2.5 flex items-center justify-center gap-3 font-mono-meta text-[10px] text-[#f5f2fb]/65 tabular-nums">
            <span>{keepsakeInput.totalStars} stars</span>
            <span aria-hidden="true" className="text-[#f5f2fb]/28">
              &middot;
            </span>
            <span className="text-[#f0c169]">{keepsakeInput.countA}</span>
            <span aria-hidden="true" className="text-[#f5f2fb]/28">
              /
            </span>
            <span className="text-[#dd8291]">{keepsakeInput.countB}</span>
            <span aria-hidden="true" className="text-[#f5f2fb]/28">
              &middot;
            </span>
            <span>{keepsakeInput.totalReasons} reasons</span>
          </div>

          <div className="mt-3.5 space-y-2 text-xs">
            <div className="text-[#f5f2fb]/55">
              <span className="font-mono-meta text-[9px] uppercase tracking-[0.14em] text-[#dd8291]/85">
                kept frame:{' '}
              </span>
              <span className="font-serif-display italic text-sm text-[#f5f2fb]/88">
                {keepsakeSummary.favoriteFrameLabel}
              </span>
            </div>
            {keepsakeSummary.firstStarText && (
              <div className="font-serif-display italic text-sm text-[#f0c169]/92">
                &ldquo;{keepsakeSummary.firstStarText}&rdquo;
              </div>
            )}
            {keepsakeSummary.featuredWishes.length > 0 && (
              <div className="font-serif-display italic text-xs text-[#f5f2fb]/75">
                &#10022; {keepsakeSummary.featuredWishes[0].author}: &ldquo;
                {keepsakeSummary.featuredWishes[0].text}&rdquo;
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          data-testid="save-keepsake-btn"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            onBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, '#f0c169', 22);
            soundEngine.playChime();
            const ok = downloadKeepsakePostcard(keepsakeInput);
            if (ok) onKeepsakeSaved?.();
          }}
          className="mt-6 min-h-[46px] rounded-full border border-[#f0c169]/50 bg-[#f0c169]/14 px-7 py-2.5 font-mono-meta text-[11px] uppercase tracking-[0.16em] text-[#f0c169] hover:border-[#f0c169] hover:bg-[#f0c169]/22 transition-colors cursor-pointer"
        >
          &#10022; Save Keepsake PNG
        </button>
      </section>
    </main>
  );
};
