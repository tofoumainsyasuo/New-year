import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCapsuleConfig } from './context/CapsuleConfigContext';
import type {
  BucketItem,
  CapsuleConfig,
  ChapterId,
  Identity,
  OpeningStage,
  OurSkyData,
  PhotoStampId,
} from './types';
import { compute2026Analytics, computeCountdown } from './utils/skyMath';
import { subscribeOurSky, type OurSkyActions } from './utils/firebaseService';
import { soundEngine } from './utils/soundEngine';
import { SkyCanvas, type SkyCanvasHandle } from './components/SkyCanvas';
import { OpeningExperience } from './components/OpeningExperience';
import { CapsuleHub } from './components/CapsuleHub';
import { WrappedChapter } from './components/WrappedChapter';
import { HighlightsChapter } from './components/HighlightsChapter';
import { BucketListChapter } from './components/BucketListChapter';
import { SongLetterChapter } from './components/SongLetterChapter';
import { IdentityModal, TopChrome } from './components/TopChrome';
import { ObservatoryOverlay } from './components/ObservatoryOverlay';
import { CuratorStudioModal } from './components/CuratorStudioModal';
import {
  ChapterTransitionOverlay,
  type ChapterTransitState,
} from './components/ChapterTransitionOverlay';

const IDENTITY_KEY = 'missedyou_identity';

function getInitialIdentity(): Identity | null {
  try {
    const val = window.localStorage.getItem(IDENTITY_KEY);
    return val === 'A' || val === 'B' ? val : null;
  } catch {
    return null;
  }
}

function getInitialStage(cfg: CapsuleConfig): OpeningStage {
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1' || params.get('edit') === '1') return 'open';
  if (params.get('preview') === '1' || cfg.bypassCountdownForPreview) return 'portal';
  const cd = computeCountdown(cfg.unlockDate, Date.now());
  return cd.isUnlocked ? 'portal' : 'countdown';
}

const CHAPTER_NEBULA_BOOST: Record<ChapterId, { a: number; b: number; c: number }> = {
  hub: { a: 0, b: 0, c: 0.07 },
  wrapped: { a: 0.06, b: 0.02, c: 0.09 },
  highlights: { a: -0.02, b: 0.07, c: 0.06 },
  bucketlist: { a: 0.05, b: -0.01, c: 0.08 },
  letter: { a: 0.03, b: 0.06, c: 0.09 },
};

export default function App() {
  const { config, hasDraft, nameFor } = useCapsuleConfig();
  const skyRef = useRef<SkyCanvasHandle | null>(null);
  const actionsRef = useRef<OurSkyActions | null>(null);

  const [openingStage, setOpeningStage] = useState<OpeningStage>(() => getInitialStage(config));
  const [activeChapter, setActiveChapter] = useState<ChapterId>('hub');
  const [curatorOpen, setCuratorOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('edit') === '1';
  });
  const [identity, setIdentity] = useState<Identity | null>(getInitialIdentity);
  const [identityModalOpen, setIdentityModalOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || params.get('edit') === '1') return false;
    return getInitialIdentity() === null;
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => soundEngine.isEnabled());
  const [isReplaying, setIsReplaying] = useState(false);
  const [observatory, setObservatory] = useState<{
    open: boolean;
    mode: 'timemachine' | '2027';
  }>({ open: false, mode: 'timemachine' });
  const [toast, setToast] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const [transitState, setTransitState] = useState<ChapterTransitState | null>(null);
  const transitTimersRef = useRef<{ swap?: number; done?: number }>({});

  const clearTransitTimers = useCallback(() => {
    if (transitTimersRef.current.swap) {
      window.clearTimeout(transitTimersRef.current.swap);
      transitTimersRef.current.swap = undefined;
    }
    if (transitTimersRef.current.done) {
      window.clearTimeout(transitTimersRef.current.done);
      transitTimersRef.current.done = undefined;
    }
  }, []);

  const [holdingPortal, setHoldingPortal] = useState(false);
  const lastHandledSignalIdRef = useRef<string | null>(null);

  const [skyData, setSkyData] = useState<OurSkyData>({
    entries: [],
    reasons: [],
    habits: { A: {}, B: {} },
    checkins: { A: {}, B: {} },
    cheers: { A: {}, B: {} },
    milestones: [],
    bucketList: [],
    firstStar2027: null,
    wishes: [],
    photoReactions: {},
    presence: { A: null, B: null },
    lastSkySignal: null,
    source: 'fallback',
    loaded: false,
  });

  const showToast = useCallback((msg: string, duration = 2400) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), duration);
  }, []);

  // Connect live to OurSky Firebase RTDB + graceful fallback
  useEffect(() => {
    const sub = subscribeOurSky((data) => {
      setSkyData(data);
    });
    actionsRef.current = sub.actions;
    return () => {
      sub.unsubscribe();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      clearTransitTimers();
    };
  }, [clearTransitTimers]);

  // Live co-viewing presence heartbeat so Inno & Yuki see when they're looking at the sky together
  useEffect(() => {
    if (!identity) return;
    const pushPresence = () => {
      actionsRef.current?.updatePresence(identity, {
        stage: openingStage,
        chapter: activeChapter,
        holdingPortal,
      });
    };
    pushPresence();
    const timer = window.setInterval(pushPresence, 22000);
    const onPageHide = () => {
      actionsRef.current?.clearPresence(identity);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [identity, openingStage, activeChapter, holdingPortal]);

  // Live incoming shooting star from the other person's screen
  useEffect(() => {
    const sig = skyData.lastSkySignal;
    if (!sig) return;
    if (lastHandledSignalIdRef.current === sig.id) return;
    lastHandledSignalIdRef.current = sig.id;

    // Ignore stale signals from earlier sessions (>12s old)
    if (Date.now() - sig.time > 12000) return;

    // If sent by the other person, launch a luminous shooting star across our sky live
    if (identity && sig.from !== identity) {
      const color = sig.from === 'B' ? '#dd8291' : '#f0c169';
      skyRef.current?.triggerLiveShootingStar(color, sig.xPct, sig.yPct);
      soundEngine.playChime();
      showToast(`✦ ${nameFor(sig.from)} sent a shooting star across your sky`, 3000);
    }
  }, [skyData.lastSkySignal, identity, nameFor, showToast]);

  const handleNavigate = useCallback(
    (chapter: ChapterId) => {
      if (chapter === activeChapter && !transitState) return;
      if (transitState && transitState.to === chapter) return;

      clearTransitTimers();
      skyRef.current?.enableOrientationParallax();
      soundEngine.playChapterTransit(chapter);

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        setTransitState(null);
        setActiveChapter(chapter);
        window.scrollTo({ top: 0, behavior: 'instant' });
        return;
      }

      const transitId = Date.now() + Math.floor(Math.random() * 1000);
      skyRef.current?.triggerChapterTransit(chapter);
      setTransitState({ id: transitId, to: chapter, phase: 'out' });

      transitTimersRef.current.swap = window.setTimeout(() => {
        setActiveChapter(chapter);
        window.scrollTo({ top: 0, behavior: 'instant' });
        setTransitState((prev) =>
          prev && prev.id === transitId ? { ...prev, phase: 'in' } : prev
        );
      }, 540);

      transitTimersRef.current.done = window.setTimeout(() => {
        setTransitState((prev) => (prev && prev.id === transitId ? null : prev));
      }, 1160);
    },
    [activeChapter, transitState, clearTransitTimers]
  );

  // Escape key closes Curator Studio, observatory, identity modal, or returns to hub
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (curatorOpen) {
        setCuratorOpen(false);
        return;
      }
      if (observatory.open) {
        setObservatory((prev) => ({ ...prev, open: false }));
        return;
      }
      if (identityModalOpen && identity) {
        setIdentityModalOpen(false);
        return;
      }
      if (openingStage === 'open' && activeChapter !== 'hub') {
        handleNavigate('hub');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [curatorOpen, observatory.open, identityModalOpen, identity, openingStage, activeChapter, handleNavigate]);

  // Mobile left-edge swipe back to 2027 hub (excluded on Polaroid deck)
  useEffect(() => {
    if (openingStage !== 'open' || activeChapter === 'hub' || activeChapter === 'highlights') return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.clientX <= 34) {
        startX = t.clientX;
        startY = t.clientY;
        tracking = true;
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!tracking || e.changedTouches.length !== 1) return;
      tracking = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = Math.abs(t.clientY - startY);
      if (dx > 85 && dy < 60) {
        handleNavigate('hub');
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [openingStage, activeChapter, handleNavigate]);

  const analytics = useMemo(
    () =>
      compute2026Analytics({
        entries: skyData.entries,
        reasons: skyData.reasons,
        habits: skyData.habits,
        checkins: skyData.checkins,
        cheers: skyData.cheers,
      }),
    [skyData.entries, skyData.reasons, skyData.habits, skyData.checkins, skyData.cheers]
  );

  // Dynamic nebula weighting by Inno's vs Yuki's share of 2026 stars + subtle chapter mood
  const shareA = analytics.totalStars > 0 ? analytics.countA / analytics.totalStars : 0.5;
  const shareB = analytics.totalStars > 0 ? analytics.countB / analytics.totalStars : 0.5;
  const mood = CHAPTER_NEBULA_BOOST[activeChapter];
  const nebulaAOpacity = Math.max(0.08, Math.min(0.46, 0.12 + 0.28 * shareA + mood.a));
  const nebulaBOpacity = Math.max(0.08, Math.min(0.46, 0.12 + 0.28 * shareB + mood.b));

  const handleSelectIdentity = (who: Identity) => {
    setIdentity(who);
    try {
      window.localStorage.setItem(IDENTITY_KEY, who);
    } catch {
      // ignore storage errors
    }
    setIdentityModalOpen(false);
    skyRef.current?.enableOrientationParallax();
    soundEngine.playChime();
    showToast(`Signed in as ${nameFor(who)}`);
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEngine.setEnabled(next);
    if (next) soundEngine.playChime();
  };

  const handleIgniteBurst = useCallback((cx: number, cy: number) => {
    skyRef.current?.triggerBurst(cx, cy, '#f0c169', 18);
    skyRef.current?.triggerParabolicSpark(cx, cy, '#dd8291');
  }, []);

  const handleEnterHub = useCallback((withReplay: boolean) => {
    setOpeningStage('open');
    setActiveChapter('hub');
    skyRef.current?.triggerChapterTransit('hub');
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (withReplay) {
      window.setTimeout(() => {
        setObservatory({ open: true, mode: 'timemachine' });
      }, 280);
    }
  }, []);

  const handleReplaySky = useCallback(() => {
    setObservatory({ open: true, mode: 'timemachine' });
  }, []);

  const handleOpenForm2027 = useCallback(() => {
    setObservatory({ open: true, mode: '2027' });
  }, []);

  const handleExportSky = () => {
    skyRef.current?.exportSnapshot();
    showToast('Saved 2026 sky as PNG');
  };

  const handleToggleBucket = (item: BucketItem) => {
    actionsRef.current?.toggleBucketItem(item);
  };

  const handleAddBucket = (text: string, addedBy: Identity) => {
    actionsRef.current?.addBucketItem(text, addedBy);
    showToast('Wish saved to 2027 garden ✦');
  };

  const handleDeleteBucket = (id: string) => {
    actionsRef.current?.deleteBucketItem(id);
  };

  const handleAddWish = (text: string, who: Identity) => {
    actionsRef.current?.addWish(text, who);
    showToast('2027 wish sealed live ✦');
  };

  const handleDeleteWish = (id: string) => {
    actionsRef.current?.deleteWish(id);
  };

  const handleTogglePhotoStamp = (photoId: string, stamp: PhotoStampId) => {
    actionsRef.current?.togglePhotoStamp(photoId, stamp);
  };

  const handleAddPhotoNote = (photoId: string, text: string, who: Identity) => {
    actionsRef.current?.addPhotoNote(photoId, text, who);
    showToast('Margin note saved to print ✦');
  };

  const handleDeletePhotoNote = (photoId: string, noteId: string) => {
    actionsRef.current?.deletePhotoNote(photoId, noteId);
  };

  const handleSendShootingStar = useCallback(() => {
    const sender: Identity = identity || 'A';
    const color = sender === 'B' ? '#dd8291' : '#f0c169';
    const xPct = 0.14 + Math.random() * 0.34;
    const yPct = 0.1 + Math.random() * 0.22;
    skyRef.current?.triggerLiveShootingStar(color, xPct, yPct);
    soundEngine.playChime();
    actionsRef.current?.sendSkySignal(sender, xPct, yPct);
    const other: Identity = sender === 'A' ? 'B' : 'A';
    showToast(`Shooting star sent across ${nameFor(other)}'s sky ✦`, 2600);
  }, [identity, nameFor, showToast]);

  const handleLightFirstStar = async (who: Identity, note: string) => {
    if (!actionsRef.current) return;
    await actionsRef.current.lightFirstStar2027(who, note, config.firebase.alsoPushToMainSky);
    // Align all 332 stars from 2026 into '2027' for a breathtaking moment around the newly lit star
    skyRef.current?.setFormation('2027');
    window.setTimeout(() => {
      skyRef.current?.setFormation('cosmos');
    }, 3200);
    showToast('First star of 2027 lit ✦', 3400);
  };

  const partnerIdentity: Identity | null = identity === 'A' ? 'B' : identity === 'B' ? 'A' : null;
  const partnerPresence = partnerIdentity ? skyData.presence[partnerIdentity] : null;
  const partnerName = partnerIdentity ? nameFor(partnerIdentity) : '';

  const keepsakeInput = useMemo(
    () => ({
      nameA: config.couple.nameA,
      nameB: config.couple.nameB,
      footerSignature: config.couple.footerSignature,
      totalStars: analytics.totalStars,
      countA: analytics.countA,
      countB: analytics.countB,
      totalReasons: analytics.totalReasons,
      firstStar2027: skyData.firstStar2027,
      wishes: skyData.wishes,
      bucketList: skyData.bucketList,
      highlights: config.highlights,
      photoReactions: skyData.photoReactions,
      coreMemoryTitle: config.wrapped.coreMemory.title,
    }),
    [
      config.couple.nameA,
      config.couple.nameB,
      config.couple.footerSignature,
      config.highlights,
      config.wrapped.coreMemory.title,
      analytics.totalStars,
      analytics.countA,
      analytics.countB,
      analytics.totalReasons,
      skyData.firstStar2027,
      skyData.wishes,
      skyData.bucketList,
      skyData.photoReactions,
    ]
  );

  const bucketDone = skyData.bucketList.filter((b) => b.done).length;
  const bucketTotal = skyData.bucketList.length;

  return (
    <div
      data-stage={openingStage}
      data-chapter={activeChapter}
      className="relative min-h-[100svh] w-full overflow-x-hidden"
    >
      {/* Fixed Layered Atmospheric Stack */}
      <div
        className="nebula"
        id="nebulaA"
        style={{ opacity: Number(nebulaAOpacity.toFixed(2)) }}
        aria-hidden="true"
      />
      <div
        className="nebula"
        id="nebulaB"
        style={{ opacity: Number(nebulaBOpacity.toFixed(2)) }}
        aria-hidden="true"
      />
      <div
        className="nebula"
        id="nebulaC"
        style={{ opacity: mood.c }}
        aria-hidden="true"
      />

      {/* Persistent Sky 2.0 Canvas Engine */}
      <SkyCanvas
        ref={skyRef}
        entries={skyData.entries}
        activeChapter={activeChapter}
        onReplayStateChange={setIsReplaying}
      />

      <div className="grain-overlay" aria-hidden="true" />
      <div className="vignette-overlay" aria-hidden="true" />

      {/* Top Chrome (Nav Pills + Live Twin-Star Presence + Circular ⋯ Dual-Border Menu) */}
      <TopChrome
        activeChapter={
          openingStage === 'open' ? (transitState ? transitState.to : activeChapter) : 'hub'
        }
        identity={identity}
        soundEnabled={soundEnabled}
        dataSource={skyData.source}
        isReplaying={isReplaying}
        isLockedCountdown={openingStage === 'countdown'}
        partnerPresence={partnerPresence}
        partnerIdentity={partnerIdentity}
        onSendShootingStar={handleSendShootingStar}
        onNavigate={handleNavigate}
        onReplaySky={handleReplaySky}
        onExportSky={handleExportSky}
        onOpenIdentityModal={() => setIdentityModalOpen(true)}
        onToggleSound={handleToggleSound}
      />

      {/* Foreground Capsule Content (dissolves cleanly when full-sky Observatory is open) */}
      <div
        className={`relative z-10 transition-opacity duration-500 ${
          observatory.open
            ? 'opacity-0 pointer-events-none select-none'
            : isReplaying
            ? 'opacity-20 pointer-events-none select-none'
            : 'opacity-100'
        }`}
      >
        <div
          className={
            transitState?.phase === 'out'
              ? 'chapter-stage-exit pointer-events-none'
              : transitState?.phase === 'in'
              ? 'chapter-stage-enter'
              : undefined
          }
        >
        {openingStage !== 'open' ? (
          <OpeningExperience
            stage={openingStage}
            partnerPresence={partnerPresence}
            partnerName={partnerName}
            onHoldingChange={setHoldingPortal}
            onSendShootingStar={handleSendShootingStar}
            onAdvanceStage={setOpeningStage}
            onIgniteBurst={handleIgniteBurst}
            onCelebrationWave={(cx, cy) =>
              skyRef.current?.triggerCelebrationWave(cx, cy, '#f0c169')
            }
            onPortalTension={(charge, ax, ay) => skyRef.current?.setPortalTension(charge, ax, ay)}
            onForm2027={(active) => skyRef.current?.setFormation(active ? '2027' : 'cosmos')}
            onEnterHub={handleEnterHub}
            onFirstUserGesture={() => skyRef.current?.enableOrientationParallax()}
          />
        ) : activeChapter === 'hub' ? (
          <CapsuleHub
            entries={analytics.entriesUsed}
            totalStars={analytics.totalStars}
            totalReasons={analytics.totalReasons}
            totalHabits={analytics.totalHabits}
            pctA={analytics.pctA}
            pctB={analytics.pctB}
            bucketDone={bucketDone}
            bucketTotal={bucketTotal}
            highlightCount={config.highlights.length}
            firstStarLit={Boolean(skyData.firstStar2027)}
            onSelectChapter={handleNavigate}
            onReplaySky={handleReplaySky}
            onForm2027={handleOpenForm2027}
            onOpenCuratorStudio={() => setCuratorOpen(true)}
          />
        ) : activeChapter === 'wrapped' ? (
          <WrappedChapter
            analytics={analytics}
            onReplaySky={handleReplaySky}
            onForm2027={handleOpenForm2027}
            onBurst={(x, y, color) => skyRef.current?.triggerBurst(x, y, color, 22)}
          />
        ) : activeChapter === 'highlights' ? (
          <HighlightsChapter
            identity={identity}
            photoReactions={skyData.photoReactions}
            onToggleStamp={handleTogglePhotoStamp}
            onAddNote={handleAddPhotoNote}
            onDeleteNote={handleDeletePhotoNote}
            onRequireIdentity={() => setIdentityModalOpen(true)}
            onBurst={(x, y, color, count) => skyRef.current?.triggerBurst(x, y, color, count)}
          />
        ) : activeChapter === 'bucketlist' ? (
          <BucketListChapter
            items={skyData.bucketList}
            identity={identity}
            onToggleItem={handleToggleBucket}
            onAddItem={handleAddBucket}
            onDeleteItem={handleDeleteBucket}
            onRequireIdentity={() => setIdentityModalOpen(true)}
            onBurst={(x, y, color, count) => skyRef.current?.triggerBurst(x, y, color, count)}
          />
        ) : (
          <SongLetterChapter
            identity={identity}
            firstStar2027={skyData.firstStar2027}
            wishes={skyData.wishes}
            keepsakeInput={keepsakeInput}
            onLightFirstStar={handleLightFirstStar}
            onAddWish={handleAddWish}
            onDeleteWish={handleDeleteWish}
            onKeepsakeSaved={() => showToast('Saved Jan 1, 2027 Keepsake PNG ✦', 2800)}
            onRequireIdentity={() => setIdentityModalOpen(true)}
            onLaunchSpark={(fx, fy, color) => skyRef.current?.triggerParabolicSpark(fx, fy, color)}
            onCelebrationWave={(fx, fy, color) =>
              skyRef.current?.triggerCelebrationWave(fx, fy, color)
            }
            onBurst={(x, y, color, count) => skyRef.current?.triggerBurst(x, y, color, count)}
          />
        )}
        </div>
      </div>

      {/* Synchronized Observatory Chapter Optical Veil */}
      <ChapterTransitionOverlay transit={transitState} />

      {/* Full-Sky 2026 Time-Machine & 2027 Constellation Observatory */}
      <ObservatoryOverlay
        open={observatory.open}
        initialMode={observatory.mode}
        entries={analytics.entriesUsed}
        onSetTimeMachineDate={(ts) => skyRef.current?.setTimeMachineDate(ts)}
        onSetFormation={(mode) => skyRef.current?.setFormation(mode)}
        onSetSpotlightStar={(starId) => skyRef.current?.setSpotlightStar(starId)}
        onSelectChapter={handleNavigate}
        onExportSky={handleExportSky}
        onClose={() => setObservatory((prev) => ({ ...prev, open: false }))}
      />

      {/* Identity Selection Modal ("which one are you?") */}
      <IdentityModal
        open={identityModalOpen}
        canDismiss={identity !== null}
        onSelect={handleSelectIdentity}
        onClose={() => setIdentityModalOpen(false)}
      />

      {/* Hidden Private Curator Studio Modal (?edit=1 or 5 taps on footer signature) */}
      <CuratorStudioModal
        open={curatorOpen}
        onClose={() => setCuratorOpen(false)}
        onToast={showToast}
        onPreviewChapter={(chapter) => {
          setOpeningStage('open');
          handleNavigate(chapter);
        }}
      />

      {/* Unobtrusive re-open handle visible ONLY while Inno has an active local draft */}
      {hasDraft && !curatorOpen && (
        <button
          type="button"
          data-testid="curator-draft-reopen-btn"
          onClick={() => setCuratorOpen(true)}
          className="fixed bottom-4 left-4 z-40 min-h-[38px] rounded-full border border-[#f0c169]/45 bg-[#0b081b]/90 px-3.5 py-1.5 font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f0c169] shadow-[0_8px_24px_rgba(5,4,13,0.72)] backdrop-blur-md hover:border-[#f0c169] hover:bg-[#140f2e] transition-colors cursor-pointer"
        >
          &#10022; Local draft · Studio
        </button>
      )}

      {/* Minimal Toast */}
      <div
        role="status"
        aria-live="polite"
        className={`fixed left-1/2 bottom-7 z-50 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 font-mono-meta text-[11px] text-[#f5f2fb] glass-menu pointer-events-none transition-all duration-200 ${
          toast ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
        }`}
      >
        {toast}
      </div>
    </div>
  );
}
