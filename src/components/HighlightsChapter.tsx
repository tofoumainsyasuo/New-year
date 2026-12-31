import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useCapsuleConfig } from '../context/CapsuleConfigContext';
import type { HighlightPhoto, Identity, PhotoReaction, PhotoStampId } from '../types';
import { soundEngine } from '../utils/soundEngine';

const PHOTO_STAMPS: Array<{ id: PhotoStampId; icon: string; label: string }> = [
  { id: 'favorite', icon: '♡', label: 'Favorite' },
  { id: 'core', icon: '✦', label: 'Core memory' },
  { id: 'miss', icon: '☾', label: 'Miss this' },
];

const CARD_REST_ROTATIONS = [-1.1, 0.9, -0.7, 1.0, -0.8, 0.6];

interface PolaroidPhotoFrameProps {
  photo: HighlightPhoto;
  resolvedSrc: string;
  index: number;
  developing?: boolean;
}

const PolaroidPhotoFrame: React.FC<PolaroidPhotoFrameProps> = ({
  photo,
  resolvedSrc,
  index,
  developing = false,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (failed) {
    return (
      <div
        className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-lg px-6 text-center transition-[filter] duration-500"
        style={{
          filter: developing
            ? 'brightness(0.48) contrast(1.16) saturate(0.35)'
            : 'brightness(1) contrast(1) saturate(1)',
          background:
            'radial-gradient(ellipse at 30% 25%, rgba(240,193,105,0.12), transparent 55%), radial-gradient(ellipse at 75% 82%, rgba(221,130,145,0.14), transparent 55%), linear-gradient(155deg, #211a42 0%, #130f2b 52%, #080614 100%)',
        }}
      >
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
          viewBox="0 0 260 260"
          aria-hidden="true"
        >
          <polyline
            points="48,58 118,42 182,74 212,132"
            fill="none"
            stroke="rgba(245,242,251,0.14)"
            strokeWidth="0.9"
            strokeDasharray="2 3"
          />
          <polyline
            points="62,192 132,210 185,196"
            fill="none"
            stroke="rgba(245,242,251,0.12)"
            strokeWidth="0.9"
          />
          <circle cx="48" cy="58" r="1.6" fill="#f0c169" />
          <circle cx="118" cy="42" r="1.3" fill="#f5f2fb" />
          <circle cx="182" cy="74" r="2" fill="#dd8291" />
          <circle cx="212" cy="132" r="1.4" fill="#f0c169" />
          <circle cx="185" cy="196" r="1.5" fill="#f5f2fb" />
          <circle cx="132" cy="210" r="1.2" fill="#dd8291" />
          <circle cx="62" cy="192" r="1.7" fill="#f5f2fb" />
        </svg>

        <span
          className="text-2xl text-[#f0c169]/85"
          style={{ textShadow: '0 0 12px rgba(240,193,105,0.28)' }}
          aria-hidden="true"
        >
          &#10022;
        </span>
        <div className="mt-3 font-serif-display italic text-base text-[#f5f2fb]/90">
          Frame 0{index + 1}
        </div>
        <div className="mt-1.5 font-mono-meta text-[10px] text-[#f5f2fb]/40 break-all">
          {photo.imagePath}
        </div>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={`${photo.location} — ${photo.date}`}
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(true)}
      className="h-full w-full rounded-[4px] object-cover select-none transition-[filter] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
      style={{
        filter: developing
          ? 'brightness(0.45) contrast(1.16) saturate(0.32)'
          : 'brightness(1) contrast(1) saturate(1)',
      }}
    />
  );
};

interface FilmstripThumbProps {
  resolvedSrc: string;
  index: number;
}

const FilmstripThumb: React.FC<FilmstripThumbProps> = ({ resolvedSrc, index }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#14102b] font-mono-meta text-[9px] text-[#f0c169]/65">
        {String(index + 1).padStart(2, '0')}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(true)}
      className="h-full w-full object-cover"
    />
  );
};

interface HighlightsChapterProps {
  identity: Identity | null;
  photoReactions: Record<string, PhotoReaction>;
  onToggleStamp: (photoId: string, stamp: PhotoStampId) => void;
  onAddNote: (photoId: string, text: string, who: Identity) => void;
  onDeleteNote: (photoId: string, noteId: string) => void;
  onRequireIdentity: () => void;
  onBurst: (x: number, y: number, color: string, count?: number) => void;
}

export const HighlightsChapter: React.FC<HighlightsChapterProps> = ({
  identity,
  photoReactions,
  onToggleStamp,
  onAddNote,
  onDeleteNote,
  onRequireIdentity,
  onBurst,
}) => {
  const { config, resolveMediaUrl, nameFor } = useCapsuleConfig();
  const photos = config.highlights;
  const total = photos.length;

  const [activeIndex, setActiveIndex] = useState(0);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    if (total > 0 && activeIndex >= total) {
      setActiveIndex(total - 1);
    }
  }, [total, activeIndex]);
  const [flipped, setFlipped] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [exitDir, setExitDir] = useState<-1 | 0 | 1>(0);
  const [developing, setDeveloping] = useState(false);
  const [glareSpot, setGlareSpot] = useState<{ x: number; y: number }>({ x: 24, y: 18 });

  const activePhoto = photos[activeIndex];
  const activeReaction: PhotoReaction = (activePhoto && photoReactions[activePhoto.id]) || {
    stamps: {},
    notes: [],
  };

  useEffect(() => {
    setNoteOpen(false);
    setNoteDraft('');
  }, [activeIndex]);

  const handleStampClick = (e: React.MouseEvent<HTMLButtonElement>, stamp: PhotoStampId) => {
    if (!activePhoto) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const wasOn = Boolean(activeReaction.stamps[stamp]);
    onToggleStamp(activePhoto.id, stamp);
    soundEngine.playChime();
    if (!wasOn) {
      onBurst(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        identity === 'A' ? '#f0c169' : '#dd8291',
        14
      );
    }
  };

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePhoto) return;
    if (!identity) {
      onRequireIdentity();
      return;
    }
    const trimmed = noteDraft.trim();
    if (!trimmed) return;
    onAddNote(activePhoto.id, trimmed, identity);
    soundEngine.playChime();
    setNoteDraft('');
    setNoteOpen(false);
  };

  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const devTimerRef = useRef<number | null>(null);

  const triggerDarkroomDevelop = useCallback(() => {
    if (devTimerRef.current !== null) {
      window.clearTimeout(devTimerRef.current);
    }
    setDeveloping(true);
    devTimerRef.current = window.setTimeout(() => {
      setDeveloping(false);
      devTimerRef.current = null;
    }, 340);
  }, []);

  useEffect(() => {
    return () => {
      if (devTimerRef.current !== null) {
        window.clearTimeout(devTimerRef.current);
      }
    };
  }, []);

  const goTo = useCallback(
    (nextIdx: number, dir: -1 | 1) => {
      setHasInteracted(true);
      setFlipped(false);
      setExitDir(dir);
      soundEngine.playShutterClick();
      window.setTimeout(() => {
        setActiveIndex((nextIdx + total) % total);
        setExitDir(0);
        setDragX(0);
        setDragY(0);
        triggerDarkroomDevelop();
      }, 175);
    },
    [total, triggerDarkroomDevelop]
  );

  const jumpToFrame = useCallback(
    (idx: number) => {
      if (idx === activeIndex) return;
      setHasInteracted(true);
      setFlipped(false);
      soundEngine.playShutterClick();
      setActiveIndex(idx);
      triggerDarkroomDevelop();
    },
    [activeIndex, triggerDarkroomDevelop]
  );

  const handleNext = useCallback(() => goTo(activeIndex + 1, -1), [activeIndex, goTo]);
  const handlePrev = useCallback(() => goTo(activeIndex - 1, 1), [activeIndex, goTo]);

  const toggleFlip = useCallback(() => {
    setHasInteracted(true);
    setFlipped((f) => !f);
    soundEngine.playPaperWhoosh();
  }, []);

  // Keyboard navigation (ArrowLeft / ArrowRight / Space / Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (
        (e.key === ' ' || e.key === 'Enter') &&
        tag !== 'BUTTON' &&
        tag !== 'A'
      ) {
        e.preventDefault();
        toggleFlip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, toggleFlip]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    activePointerIdRef.current = e.pointerId;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, time: performance.now() };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const rx = ((e.clientX - rect.left) / rect.width) * 100;
      const ry = ((e.clientY - rect.top) / rect.height) * 100;
      setGlareSpot({
        x: Math.max(5, Math.min(95, rx)),
        y: Math.max(5, Math.min(95, ry)),
      });
    }

    if (!pointerStartRef.current || activePointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = (e.clientY - pointerStartRef.current.y) * 0.25;
    setDragX(dx);
    setDragY(dy);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current || activePointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    const dt = Math.max(1, performance.now() - pointerStartRef.current.time);
    const velocity = Math.abs(dx) / dt;

    pointerStartRef.current = null;
    activePointerIdRef.current = null;
    setIsDragging(false);

    if (Math.hypot(dx, dy) < 10) {
      setDragX(0);
      setDragY(0);
      toggleFlip();
      return;
    }

    if (Math.abs(dx) > 78 || (Math.abs(dx) > 36 && velocity > 0.45)) {
      if (dx < 0) handleNext();
      else handlePrev();
    } else {
      setDragX(0);
      setDragY(0);
    }
  };

  // Render top 3 cards of the stack (active + next 2 beneath)
  const visibleOffsets = [2, 1, 0].filter((offset) => offset < total);
  const sheenOffset = Math.max(-45, Math.min(45, dragX * 0.22));

  return (
    <main
      data-testid="chapter-highlights"
      className="relative z-10 mx-auto flex min-h-[100svh] w-full max-w-2xl flex-col items-center justify-center px-4 pt-18 pb-10 sm:px-8"
    >
      <header className="text-center animate-stage-enter">
        <div className="font-mono-meta text-[11px] uppercase tracking-[0.24em] text-[#dd8291]/85">
          chapter 0 · darkroom archive
        </div>
        <h1 className="mt-2 font-serif-display text-3xl sm:text-4xl font-medium leading-tight text-[#f5f2fb]">
          Frames from <span className="italic font-semibold text-[#f0c169]">2026</span>.
        </h1>
      </header>

      {/* Draggable / Swipeable 3D Darkroom Gallery Stack */}
      <div className="relative mt-5 sm:mt-6 h-[346px] sm:h-[364px] w-[min(84vw,292px)] sm:w-[308px] perspective-1200 select-none">
        {visibleOffsets.map((offset) => {
          const idx = (activeIndex + offset) % total;
          const photo = photos[idx];
          const isTop = offset === 0;
          const baseRot = CARD_REST_ROTATIONS[idx % CARD_REST_ROTATIONS.length];

          let translateX = 0;
          let translateY = offset * 11;
          let scale = 1 - offset * 0.045;
          let rot = baseRot;
          let opacity = 1 - offset * 0.16;

          if (isTop) {
            if (exitDir !== 0) {
              translateX = exitDir * 340;
              rot = exitDir * 16;
              opacity = 0;
            } else {
              translateX = dragX;
              translateY = dragY;
              rot = baseRot * 0.35 + dragX * 0.055;
            }
          }

          return (
            <div
              key={`${photo.id}-${offset}`}
              data-testid={isTop ? 'active-polaroid' : undefined}
              onPointerDown={isTop ? onPointerDown : undefined}
              onPointerMove={isTop ? onPointerMove : undefined}
              onPointerUp={isTop ? finishDrag : undefined}
              onPointerCancel={isTop ? finishDrag : undefined}
              style={{
                zIndex: 10 - offset,
                opacity,
                transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale}) rotate(${rot}deg)`,
                transition:
                  isTop && isDragging
                    ? 'none'
                    : 'transform 0.36s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease',
                touchAction: isTop ? 'pan-y' : 'auto',
              }}
              className={`interactive-surface absolute inset-0 ${
                isTop ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
              }`}
            >
              {/* 3D Flipping Inner Card */}
              <div
                className={`relative h-full w-full preserve-3d transition-transform duration-500 ${
                  isTop && flipped ? 'rotate-y-180' : ''
                }`}
                style={{ transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
              >
                {/* FRONT — Darkroom Silver-Halide Print */}
                <div className="backface-hidden absolute inset-0 flex flex-col rounded-xl border border-[#f5f2fb]/18 bg-[#120e26]/96 p-3.5 pb-5 shadow-[0_26px_64px_rgba(5,4,13,0.78),0_4px_14px_rgba(5,4,13,0.5),inset_0_1px_0_rgba(255,255,255,0.1)]">
                  {/* Film-frame edge imprint */}
                  <div className="mb-2 flex items-center justify-between px-0.5 font-mono-meta text-[9px] uppercase tracking-[0.22em] text-[#f5f2fb]/42">
                    <span>
                      exp {String(idx + 1).padStart(2, '0')}a / {String(total).padStart(2, '0')}
                    </span>
                    <span className="text-[#f0c169]/72">
                      iso 400 &#10022;
                    </span>
                  </div>

                  <div className="relative flex-1 overflow-hidden rounded-[4px] border border-[#f5f2fb]/10 bg-[#080612]">
                    <PolaroidPhotoFrame
                      photo={photo}
                      resolvedSrc={resolveMediaUrl(photo.imagePath)}
                      index={idx}
                      developing={isTop && developing}
                    />
                    {/* Subtle chemical wash veil while developing */}
                    {isTop && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
                        style={{
                          opacity: developing ? 0.55 : 0,
                          background:
                            'radial-gradient(circle at 50% 45%, rgba(240,193,105,0.16), rgba(5,4,13,0.65) 85%)',
                        }}
                      />
                    )}
                    {/* Dynamic diagonal glass sheen shifting with drag */}
                    {isTop && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background: `linear-gradient(118deg, transparent ${30 + sheenOffset}%, rgba(245,242,251,0.08) ${48 + sheenOffset}%, transparent ${64 + sheenOffset}%)`,
                        }}
                      />
                    )}
                  </div>

                  <div className="mt-3.5 flex items-baseline justify-between gap-2 px-0.5">
                    <span className="font-serif-display italic text-base text-[#f5f2fb]/92 truncate">
                      {photo.location}
                    </span>
                    <span className="font-mono-meta text-[10px] uppercase tracking-[0.1em] text-[#f5f2fb]/46 shrink-0">
                      {photo.date}
                    </span>
                  </div>
                </div>

                {/* BACK — Matte Obsidian Archival Cardstock with Metallic Glare */}
                <div
                  className="backface-hidden rotate-y-180 paper-crease absolute inset-0 flex flex-col justify-between overflow-hidden rounded-xl border border-[#f0c169]/24 p-6 sm:p-7 shadow-[0_26px_64px_rgba(5,4,13,0.78)]"
                  style={{
                    background: `radial-gradient(circle at ${glareSpot.x}% ${glareSpot.y}%, rgba(240,193,105,0.12), transparent 52%), linear-gradient(165deg, #16112b 0%, #0b0819 100%)`,
                  }}
                >
                  <div className="flex items-center justify-between font-mono-meta text-[10px] uppercase tracking-[0.2em] text-[#f0c169]/78">
                    <span>{photo.date}</span>
                    <span>
                      {String(idx + 1).padStart(2, '0')}a / {String(total).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="my-auto py-4 text-center">
                    <div className="mb-5 flex flex-col items-center gap-2.5">
                      <span className="font-mono-meta text-[9px] uppercase tracking-[0.28em] text-[#dd8291]/80">
                        silver print · 2026
                      </span>
                      <span aria-hidden="true" className="h-[1px] w-10 bg-[#f5f2fb]/16" />
                    </div>
                    <p
                      data-testid="polaroid-back-caption"
                      className="font-serif-display italic text-lg sm:text-xl leading-relaxed text-[#f5f2fb]/90"
                    >
                      {photo.caption}
                    </p>
                    {photoReactions[photo.id]?.notes?.length ? (
                      <div className="mt-4 space-y-1.5 border-t border-[#f5f2fb]/10 pt-3 text-left">
                        {photoReactions[photo.id].notes.slice(-2).map((n) => (
                          <p
                            key={n.id}
                            className="font-serif-display italic text-xs leading-snug text-[#f5f2fb]/75"
                          >
                            <span
                              className="mr-1.5 font-mono-meta text-[9px] not-italic uppercase tracking-[0.14em]"
                              style={{ color: n.who === 'B' ? '#dd8291' : '#f0c169' }}
                            >
                              {nameFor(n.who)}:
                            </span>
                            &ldquo;{n.text}&rdquo;
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="border-t border-[#f5f2fb]/10 pt-3 flex items-center justify-between font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f5f2fb]/42">
                    <span>{photo.location}</span>
                    <span>tap to flip back</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Darkroom Stamps & Margin Note Strip (synced live via Firebase) */}
      {activePhoto && (
        <div
          data-testid="photo-reactions-bar"
          className="mt-5 w-full max-w-md flex flex-col items-center gap-2.5"
        >
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {PHOTO_STAMPS.map((s) => {
              const active = Boolean(activeReaction.stamps[s.id]);
              return (
                <button
                  key={s.id}
                  type="button"
                  data-testid={`photo-stamp-${s.id}`}
                  aria-pressed={active}
                  onClick={(e) => handleStampClick(e, s.id)}
                  className={`min-h-[36px] rounded-full border px-3 py-1 font-mono-meta text-[10px] tracking-[0.1em] transition-all cursor-pointer ${
                    active
                      ? 'border-[#dd8291]/60 bg-[#dd8291]/18 text-[#f5f2fb]'
                      : 'border-[#f5f2fb]/14 bg-[#0b081a]/65 text-[#f5f2fb]/62 hover:border-[#f0c169]/40 hover:text-[#f5f2fb]'
                  }`}
                >
                  <span
                    className={`mr-1.5 ${active ? 'text-[#dd8291]' : 'text-[#f0c169]/70'}`}
                    aria-hidden="true"
                  >
                    {s.icon}
                  </span>
                  {s.label}
                </button>
              );
            })}

            <button
              type="button"
              data-testid="toggle-photo-note-btn"
              onClick={() => {
                if (!identity) {
                  onRequireIdentity();
                  return;
                }
                setNoteOpen((o) => !o);
              }}
              className={`min-h-[36px] rounded-full border px-3 py-1 font-mono-meta text-[10px] tracking-[0.1em] transition-all cursor-pointer ${
                noteOpen
                  ? 'border-[#f0c169]/55 bg-[#f0c169]/15 text-[#f0c169]'
                  : 'border-[#f5f2fb]/14 bg-[#0b081a]/65 text-[#f5f2fb]/62 hover:border-[#f0c169]/40 hover:text-[#f5f2fb]'
              }`}
            >
              + margin note
            </button>
          </div>

          {activeReaction.notes.length > 0 && (
            <div data-testid="photo-margin-notes" className="w-full space-y-1.5">
              {activeReaction.notes.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#f5f2fb]/10 bg-[#0b081a]/70 px-3.5 py-2 text-left"
                >
                  <p className="min-w-0 flex-1 font-serif-display italic text-xs sm:text-sm text-[#f5f2fb]/88">
                    <span
                      className="mr-2 font-mono-meta text-[9px] not-italic uppercase tracking-[0.14em]"
                      style={{ color: n.who === 'B' ? '#dd8291' : '#f0c169' }}
                    >
                      {nameFor(n.who)}
                    </span>
                    &ldquo;{n.text}&rdquo;
                  </p>
                  <button
                    type="button"
                    aria-label="Delete margin note"
                    onClick={() => onDeleteNote(activePhoto.id, n.id)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#f5f2fb]/35 hover:text-[#dd8291] cursor-pointer"
                  >
                    &times;
                  </button>
                </div>
              ))}
            </div>
          )}

          {noteOpen && (
            <form onSubmit={handleNoteSubmit} className="flex w-full gap-2">
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                maxLength={120}
                autoFocus
                aria-label="Add a margin note to this photo"
                placeholder={`pencil a note on this print as ${identity ? nameFor(identity) : 'you'}...`}
                className="min-w-0 flex-1 min-h-[40px] rounded-xl border border-[#f5f2fb]/16 bg-[#070512]/80 px-3.5 py-1.5 text-xs sm:text-sm text-[#f5f2fb] placeholder:text-[#f5f2fb]/36 focus:border-[#f0c169]/55 focus:outline-none"
              />
              <button
                type="submit"
                data-testid="submit-photo-note-btn"
                className="min-h-[40px] shrink-0 rounded-xl bg-[#f0c169] px-4 font-mono-meta text-[10px] font-semibold uppercase tracking-[0.14em] text-[#05040d] hover:brightness-105 cursor-pointer"
              >
                Save
              </button>
            </form>
          )}
        </div>
      )}

      {/* Subtle First-Interaction Hint */}
      <p
        className={`mt-3 font-mono-meta text-[11px] uppercase tracking-[0.16em] text-[#f5f2fb]/45 transition-opacity duration-500 ${
          hasInteracted ? 'opacity-0' : 'opacity-100'
        }`}
      >
        tap print to flip · swipe or pick a negative below
      </p>

      {/* Accessible Controls: Prev / Flip / Next */}
      <div className="mt-3.5 flex items-center gap-3">
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Previous highlight photo"
          className="glass-pill flex h-11 w-11 items-center justify-center rounded-full text-[#f5f2fb]/80 hover:border-[#f0c169]/45 hover:text-[#f0c169] active:scale-95 transition-all cursor-pointer"
        >
          &larr;
        </button>

        <button
          type="button"
          onClick={toggleFlip}
          aria-label={flipped ? 'Flip photo to front' : 'Flip photo to read backstory'}
          className="glass-pill min-h-[44px] rounded-full px-5 font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[#f5f2fb]/85 hover:border-[#f0c169]/45 hover:text-[#f0c169] active:scale-95 transition-all cursor-pointer"
        >
          {flipped ? 'Show print' : 'Flip print'}
        </button>

        <button
          type="button"
          onClick={handleNext}
          aria-label="Next highlight photo"
          className="glass-pill flex h-11 w-11 items-center justify-center rounded-full text-[#f5f2fb]/80 hover:border-[#f0c169]/45 hover:text-[#f0c169] active:scale-95 transition-all cursor-pointer"
        >
          &rarr;
        </button>
      </div>

      {/* 35mm Contact Filmstrip Rail */}
      <div
        data-testid="filmstrip-rail"
        className="mt-5 w-full max-w-md rounded-xl border border-[#f5f2fb]/14 bg-[#090714]/88 px-2.5 py-2 shadow-[0_14px_34px_rgba(5,4,13,0.6)] backdrop-blur-md"
      >
        {/* Top sprocket notches */}
        <div aria-hidden="true" className="mb-1.5 flex items-center justify-between px-1.5">
          {Array.from({ length: 12 }).map((_, i) => (
            <span key={i} className="h-1.5 w-2.5 rounded-[1px] bg-[#f5f2fb]/16" />
          ))}
        </div>

        {/* Contact negative cells */}
        <div
          className="grid grid-cols-6 gap-1.5"
          role="tablist"
          aria-label="Choose highlight photo"
        >
          {photos.map((p, idx) => {
            const isCur = idx === activeIndex;
            const reaction = photoReactions[p.id];
            const hasStampOrNote = Boolean(
              reaction &&
                (Object.values(reaction.stamps).some(Boolean) || reaction.notes.length > 0)
            );
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={isCur}
                aria-label={`View photo ${idx + 1}`}
                onClick={() => jumpToFrame(idx)}
                className={`group relative aspect-[4/3] overflow-hidden rounded-[3px] border transition-all duration-200 cursor-pointer ${
                  isCur
                    ? 'border-[#f0c169] ring-1 ring-[#f0c169]/55 opacity-100 scale-[1.03]'
                    : 'border-[#f5f2fb]/15 opacity-50 hover:opacity-85 hover:border-[#f5f2fb]/35'
                }`}
              >
                <FilmstripThumb resolvedSrc={resolveMediaUrl(p.imagePath)} index={idx} />
                {hasStampOrNote && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0.5 left-1 text-[8px] leading-none text-[#dd8291]"
                  >
                    &#9825;
                  </span>
                )}
                <span
                  className={`pointer-events-none absolute right-0.5 bottom-0.5 rounded-[2px] bg-[#05040d]/80 px-1 font-mono-meta text-[8px] leading-tight ${
                    isCur ? 'text-[#f0c169]' : 'text-[#f5f2fb]/60'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bottom sprocket notches + Kodak-style film code */}
        <div aria-hidden="true" className="mt-1.5 flex items-center justify-between px-1.5">
          {Array.from({ length: 12 }).map((_, i) => (
            <span key={i} className="h-1.5 w-2.5 rounded-[1px] bg-[#f5f2fb]/16" />
          ))}
        </div>
      </div>
    </main>
  );
};
