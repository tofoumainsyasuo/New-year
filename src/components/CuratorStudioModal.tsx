import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCapsuleConfig } from '../context/CapsuleConfigContext';
import type { ChapterId, HighlightPhoto, Identity } from '../types';
import {
  buildGitHubChecklist,
  computeCuratorReadiness,
  isPlaceholderValue,
  serializeConfigTs,
  type SectionReadiness,
} from '../utils/curatorLogic';
import { soundEngine } from '../utils/soundEngine';

type StudioTabId = SectionReadiness['id'];

interface CuratorStudioModalProps {
  open: boolean;
  onClose: () => void;
  onToast: (msg: string, duration?: number) => void;
  onPreviewChapter?: (chapter: ChapterId) => void;
}

const INPUT_BASE =
  'w-full min-h-[44px] rounded-xl border bg-[#070512]/80 px-3.5 py-2.5 text-sm text-[#f5f2fb] placeholder:text-[#f5f2fb]/30 focus:border-[#f0c169]/65 focus:outline-none transition-colors';

const TEXTAREA_BASE =
  'w-full rounded-xl border bg-[#070512]/80 px-3.5 py-2.5 text-sm leading-relaxed text-[#f5f2fb] placeholder:text-[#f5f2fb]/30 focus:border-[#f0c169]/65 focus:outline-none transition-colors resize-y';

function fieldBorderClass(value: string): string {
  return isPlaceholderValue(value)
    ? 'border-[#f0c169]/38'
    : 'border-[#f5f2fb]/14';
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const FieldLabel: React.FC<{
  label: string;
  value?: string;
  hint?: string;
  htmlFor?: string;
}> = ({ label, value, hint, htmlFor }) => {
  const needsFill = value !== undefined && isPlaceholderValue(value);
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <label
        htmlFor={htmlFor}
        className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/60"
      >
        {label}
      </label>
      {needsFill ? (
        <span className="font-mono-meta text-[9px] uppercase tracking-[0.14em] text-[#f0c169]/85">
          needs your text
        </span>
      ) : hint ? (
        <span className="font-mono-meta text-[9px] tracking-[0.06em] text-[#f5f2fb]/38">
          {hint}
        </span>
      ) : null}
    </div>
  );
};

export const CuratorStudioModal: React.FC<CuratorStudioModalProps> = ({
  open,
  onClose,
  onToast,
  onPreviewChapter,
}) => {
  const {
    config,
    hasDraft,
    mediaUrls,
    mediaMeta,
    resolveMediaUrl,
    updateConfig,
    attachMediaFile,
    removeMediaFile,
    resetDraft,
  } = useCapsuleConfig();

  const [activeTab, setActiveTab] = useState<StudioTabId>('launch');
  const [confirmReset, setConfirmReset] = useState(false);
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const attachedSet = useMemo(() => new Set(Object.keys(mediaUrls)), [mediaUrls]);
  const readiness = useMemo(
    () => computeCuratorReadiness(config, attachedSet),
    [config, attachedSet]
  );

  const attachedMediaNames = useMemo(() => {
    const map: Record<string, string> = {};
    Object.entries(mediaMeta).forEach(([k, v]) => {
      map[k] = v.name;
    });
    return map;
  }, [mediaMeta]);

  const attachedMediaCount = readiness.mediaSlots.filter((s) => s.attachedLocally).length;

  useEffect(() => {
    if (!open) {
      setConfirmReset(false);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  if (!open) return null;

  const handleFileAttach = async (assetPath: string, file: File | undefined) => {
    if (!file) return;
    setBusyPath(assetPath);
    try {
      await attachMediaFile(assetPath, file);
      soundEngine.playChime();
      if (file.size > 12 * 1024 * 1024) {
        onToast(`Attached ${file.name} (${formatBytes(file.size)}) — consider compressing before GitHub upload`, 3800);
      } else {
        onToast(`Attached ${file.name} for live preview`);
      }
    } catch {
      onToast('Could not read that file in browser storage');
    } finally {
      setBusyPath(null);
    }
  };

  const handleFileRemove = async (assetPath: string) => {
    await removeMediaFile(assetPath);
    onToast('Removed local preview file');
  };

  const handleDownloadConfig = () => {
    const content = serializeConfigTs(config);
    triggerTextDownload('config.ts', content, 'text/typescript;charset=utf-8');
    soundEngine.playChime();
    onToast('Downloaded config.ts — replace src/config.ts in GitHub', 3200);
  };

  const handleCopyConfig = async () => {
    try {
      await navigator.clipboard.writeText(serializeConfigTs(config));
      soundEngine.playChime();
      onToast('Copied full src/config.ts to clipboard');
    } catch {
      onToast('Clipboard unavailable — use Download config.ts instead');
    }
  };

  const handleDownloadChecklist = () => {
    const content = buildGitHubChecklist(config, attachedMediaNames);
    triggerTextDownload('github-upload-checklist.txt', content);
    soundEngine.playChime();
    onToast('Downloaded GitHub upload checklist');
  };

  const handleCopyChecklist = async () => {
    try {
      await navigator.clipboard.writeText(buildGitHubChecklist(config, attachedMediaNames));
      soundEngine.playChime();
      onToast('Copied GitHub checklist to clipboard');
    } catch {
      onToast('Clipboard unavailable — use Download checklist instead');
    }
  };

  const handleResetConfirm = async () => {
    await resetDraft();
    setConfirmReset(false);
    soundEngine.playChime();
    onToast('Cleared local draft — restored committed config.ts');
  };

  const jumpToPreview = (chapter: ChapterId) => {
    soundEngine.playChime();
    onClose();
    onPreviewChapter?.(chapter);
  };

  // --- Highlight array helpers ---
  const addHighlightFrame = () => {
    updateConfig((prev) => {
      const usedNums = prev.highlights.map((h) => {
        const m = h.imagePath.match(/(\d+)\.[^.]+$/);
        return m ? Number(m[1]) : 0;
      });
      const nextNum = Math.max(prev.highlights.length, ...usedNums) + 1;
      const newFrame: HighlightPhoto = {
        id: `photo-${nextNum}`,
        imagePath: `assets/photos/${nextNum}.jpg`,
        date: '[Month 2026]',
        location: `[Location ${nextNum}]`,
        caption: `[Short caption or backstory for photo ${nextNum}.]`,
      };
      return { ...prev, highlights: [...prev.highlights, newFrame] };
    });
    soundEngine.playChime();
  };

  const moveHighlight = (idx: number, dir: -1 | 1) => {
    updateConfig((prev) => {
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.highlights.length) return prev;
      const copy = [...prev.highlights];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return { ...prev, highlights: copy };
    });
  };

  const removeHighlight = (idx: number) => {
    updateConfig((prev) => {
      if (prev.highlights.length <= 1) return prev;
      return {
        ...prev,
        highlights: prev.highlights.filter((_, i) => i !== idx),
      };
    });
  };

  // --- Bucket list array helpers ---
  const addBucketSeed = () => {
    updateConfig((prev) => ({
      ...prev,
      bucketList: [
        ...prev.bucketList,
        { text: `[Bucket list item ${prev.bucketList.length + 1}]`, addedBy: 'A' },
      ],
    }));
    soundEngine.playChime();
  };

  const moveBucketSeed = (idx: number, dir: -1 | 1) => {
    updateConfig((prev) => {
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.bucketList.length) return prev;
      const copy = [...prev.bucketList];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return { ...prev, bucketList: copy };
    });
  };

  const removeBucketSeed = (idx: number) => {
    updateConfig((prev) => ({
      ...prev,
      bucketList: prev.bucketList.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div
      data-testid="curator-studio-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="curator-studio-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#05040d]/82 sm:p-5 backdrop-blur-lg"
    >
      <div className="relative flex h-[94svh] sm:h-[min(88svh,820px)] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-[#f5f2fb]/16 bg-[#0b081b]/96 shadow-[0_28px_80px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.08)] animate-stage-enter">
        {/* Top Studio Header */}
        <header className="shrink-0 border-b border-[#f5f2fb]/10 px-5 pt-5 pb-3.5 sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="font-mono-meta text-[10px] uppercase tracking-[0.24em] text-[#f0c169]/85">
                private curator studio · local draft preview
              </div>
              <h2
                id="curator-studio-title"
                className="mt-1 font-serif-display italic text-2xl sm:text-3xl font-medium text-[#f5f2fb]"
              >
                Personalize Your <span className="text-[#f0c169]">2027</span> Capsule
              </h2>
              <div
                data-testid="curator-readiness-line"
                className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-meta text-[11px] text-[#f5f2fb]/55 tabular-nums"
              >
                <span className="text-[#f5f2fb]/85">
                  {readiness.completedFields} / {readiness.totalFields} fields ready
                </span>
                <span aria-hidden="true" className="text-[#f5f2fb]/28">&middot;</span>
                <span className={readiness.remainingPlaceholders > 0 ? 'text-[#f0c169]' : 'text-[#dd8291]'}>
                  {readiness.remainingPlaceholders === 0
                    ? 'no placeholders left'
                    : `${readiness.remainingPlaceholders} placeholders left`}
                </span>
                <span aria-hidden="true" className="text-[#f5f2fb]/28">&middot;</span>
                <span>
                  {attachedMediaCount} / {readiness.mediaSlots.length} media previewed
                </span>
              </div>
            </div>

            <button
              type="button"
              data-testid="curator-close-btn"
              aria-label="Close Curator Studio"
              onClick={onClose}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#f5f2fb]/14 bg-[#f5f2fb]/[0.04] text-lg text-[#f5f2fb]/75 hover:border-[#f0c169]/45 hover:text-[#f5f2fb] transition-colors cursor-pointer"
            >
              &times;
            </button>
          </div>

          {/* Razor-thin readiness hairline */}
          <div className="mt-3.5 h-[2px] w-full overflow-hidden rounded-full bg-[#f5f2fb]/10">
            <div
              className="h-full bg-gradient-to-r from-[#f0c169] to-[#dd8291] transition-all duration-500 ease-out"
              style={{ width: `${readiness.percentComplete}%` }}
            />
          </div>

          {/* 5 Guided Chapter Tabs */}
          <nav
            aria-label="Curator Studio sections"
            className="thin-scroll mt-3.5 -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5"
          >
            {readiness.sections.map((sec) => {
              const isActive = activeTab === sec.id;
              const isComplete = sec.completed === sec.total && sec.total > 0;
              const tabLabel =
                sec.id === 'launch'
                  ? 'Launch & Intro'
                  : sec.id === 'wrapped'
                  ? '2026 Wrapped'
                  : sec.id === 'highlights'
                  ? 'Highlights'
                  : sec.id === 'bucketlist'
                  ? 'Bucket List'
                  : 'Song, Letter & Export';
              return (
                <button
                  key={sec.id}
                  type="button"
                  data-testid={`curator-tab-${sec.id}`}
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => setActiveTab(sec.id)}
                  className={`flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono-meta text-[11px] tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'border-[#f0c169]/55 bg-[#f0c169]/15 text-[#f0c169]'
                      : 'border-[#f5f2fb]/10 bg-[#f5f2fb]/[0.03] text-[#f5f2fb]/65 hover:border-[#f5f2fb]/24 hover:text-[#f5f2fb]'
                  }`}
                >
                  <span>{tabLabel}</span>
                  <span
                    className={`text-[10px] tabular-nums ${
                      isActive
                        ? 'text-[#f0c169]'
                        : isComplete
                        ? 'text-[#dd8291]/90'
                        : 'text-[#f5f2fb]/38'
                    }`}
                  >
                    {sec.completed}/{sec.total}
                  </span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Scrollable Section Body */}
        <div
          ref={scrollRef}
          className="thin-scroll flex-1 overflow-y-auto px-5 py-6 sm:px-7 space-y-6"
        >
          {/* TAB 1: LAUNCH & INTRO */}
          {activeTab === 'launch' && (
            <div className="space-y-6" data-testid="curator-panel-launch">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="font-serif-display italic text-xl text-[#f5f2fb]">
                    Couple &amp; Midnight Launch
                  </h3>
                  <p className="mt-0.5 text-xs text-[#f5f2fb]/55">
                    Set names, footer signature, midnight unlock time, and the unfolding welcome note.
                  </p>
                </div>
                {onPreviewChapter && (
                  <button
                    type="button"
                    onClick={() => jumpToPreview('hub')}
                    className="font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f0c169] hover:underline cursor-pointer"
                  >
                    Preview Hub &rarr;
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Name A (Gold)" value={config.couple.nameA} htmlFor="cs-nameA" />
                  <input
                    id="cs-nameA"
                    type="text"
                    value={config.couple.nameA}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        couple: { ...prev.couple, nameA: e.target.value },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.couple.nameA)}`}
                  />
                </div>
                <div>
                  <FieldLabel label="Name B (Rose)" value={config.couple.nameB} htmlFor="cs-nameB" />
                  <input
                    id="cs-nameB"
                    type="text"
                    value={config.couple.nameB}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        couple: { ...prev.couple, nameB: e.target.value },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.couple.nameB)}`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel
                    label="Hub Footer Signature"
                    value={config.couple.footerSignature}
                    hint="5 taps on this text re-opens Studio"
                    htmlFor="cs-footerSig"
                  />
                  <input
                    id="cs-footerSig"
                    type="text"
                    value={config.couple.footerSignature}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        couple: { ...prev.couple, footerSignature: e.target.value },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.couple.footerSignature)}`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel
                    label="Midnight Unlock Date (Local ISO)"
                    value={config.unlockDate}
                    hint="YYYY-MM-DDTHH:mm:ss"
                    htmlFor="cs-unlockDate"
                  />
                  <input
                    id="cs-unlockDate"
                    type="text"
                    value={config.unlockDate}
                    onChange={(e) =>
                      updateConfig((prev) => ({ ...prev, unlockDate: e.target.value }))
                    }
                    placeholder="2027-01-01T00:00:00"
                    className={`${INPUT_BASE} font-mono-meta text-xs ${fieldBorderClass(config.unlockDate)}`}
                  />
                </div>
              </div>

              {/* Clean Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-start justify-between gap-3 rounded-2xl border border-[#f5f2fb]/12 bg-[#f5f2fb]/[0.025] p-4 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-[#f5f2fb]">Skip countdown screen</div>
                    <div className="mt-0.5 text-xs text-[#f5f2fb]/50">
                      Jump straight to the 2027 ignition star instead of waiting for midnight.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.bypassCountdownForPreview}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        bypassCountdownForPreview: e.target.checked,
                      }))
                    }
                    className="mt-1 h-5 w-5 accent-[#f0c169] cursor-pointer"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 rounded-2xl border border-[#f5f2fb]/12 bg-[#f5f2fb]/[0.025] p-4 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-[#f5f2fb]">
                      Cross-post first 2027 star to OurSky
                    </div>
                    <div className="mt-0.5 text-xs text-[#f5f2fb]/50">
                      Keep off while testing; turn on right before midnight if you want it added to OurSky&apos;s main sky.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.firebase.alsoPushToMainSky}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        firebase: {
                          ...prev.firebase,
                          alsoPushToMainSky: e.target.checked,
                        },
                      }))
                    }
                    className="mt-1 h-5 w-5 accent-[#f0c169] cursor-pointer"
                  />
                </label>
              </div>

              {/* Intro Note */}
              <div className="border-t border-[#f5f2fb]/10 pt-5 space-y-4">
                <h4 className="font-serif-display italic text-lg text-[#f5f2fb]">
                  Unfolding Welcome Note
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="Eyebrow" value={config.introNote.eyebrow} htmlFor="cs-intro-eyebrow" />
                    <input
                      id="cs-intro-eyebrow"
                      type="text"
                      value={config.introNote.eyebrow}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          introNote: { ...prev.introNote, eyebrow: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.introNote.eyebrow)}`}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Open Button Label" value={config.introNote.ctaLabel} htmlFor="cs-intro-cta" />
                    <input
                      id="cs-intro-cta"
                      type="text"
                      value={config.introNote.ctaLabel}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          introNote: { ...prev.introNote, ctaLabel: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.introNote.ctaLabel)}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <FieldLabel label="Welcome Heading" value={config.introNote.heading} htmlFor="cs-intro-heading" />
                    <input
                      id="cs-intro-heading"
                      type="text"
                      value={config.introNote.heading}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          introNote: { ...prev.introNote, heading: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.introNote.heading)}`}
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/60">
                      Welcome Paragraphs ({config.introNote.paragraphs.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          introNote: {
                            ...prev.introNote,
                            paragraphs: [...prev.introNote.paragraphs, ''],
                          },
                        }))
                      }
                      className="min-h-[34px] rounded-lg border border-[#f5f2fb]/14 bg-[#f5f2fb]/[0.04] px-3 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f0c169] hover:border-[#f0c169]/45 cursor-pointer"
                    >
                      + Add paragraph
                    </button>
                  </div>
                  {config.introNote.paragraphs.map((para, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-meta text-[9px] uppercase tracking-[0.16em] text-[#f5f2fb]/42">
                          Paragraph {idx + 1}
                        </span>
                        {config.introNote.paragraphs.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateConfig((prev) => ({
                                ...prev,
                                introNote: {
                                  ...prev.introNote,
                                  paragraphs: prev.introNote.paragraphs.filter((_, i) => i !== idx),
                                },
                              }))
                            }
                            className="font-mono-meta text-[10px] text-[#dd8291]/80 hover:text-[#dd8291] cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={para}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            introNote: {
                              ...prev.introNote,
                              paragraphs: prev.introNote.paragraphs.map((p, i) =>
                                i === idx ? e.target.value : p
                              ),
                            },
                          }))
                        }
                        className={`${TEXTAREA_BASE} ${fieldBorderClass(para)}`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 2026 WRAPPED */}
          {activeTab === 'wrapped' && (
            <div className="space-y-6" data-testid="curator-panel-wrapped">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="font-serif-display italic text-xl text-[#f5f2fb]">
                    2026 Keepsakes &amp; Top 3 Soundtrack
                  </h3>
                  <p className="mt-0.5 text-xs text-[#f5f2fb]/55">
                    Part I pulls automatically from your live OurSky stars; customize Part II below.
                  </p>
                </div>
                {onPreviewChapter && (
                  <button
                    type="button"
                    onClick={() => jumpToPreview('wrapped')}
                    className="font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f0c169] hover:underline cursor-pointer"
                  >
                    Preview Wrapped &rarr;
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Time Together Value" value={config.wrapped.timeTogether.value} />
                  <input
                    type="text"
                    value={config.wrapped.timeTogether.value}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        wrapped: {
                          ...prev.wrapped,
                          timeTogether: { ...prev.wrapped.timeTogether, value: e.target.value },
                        },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.wrapped.timeTogether.value)}`}
                  />
                </div>
                <div>
                  <FieldLabel label="Time Together Caption" value={config.wrapped.timeTogether.caption} />
                  <input
                    type="text"
                    value={config.wrapped.timeTogether.caption}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        wrapped: {
                          ...prev.wrapped,
                          timeTogether: { ...prev.wrapped.timeTogether, caption: e.target.value },
                        },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.wrapped.timeTogether.caption)}`}
                  />
                </div>

                <div>
                  <FieldLabel label="Phrase of the Year" value={config.wrapped.phraseOfTheYear.phrase} />
                  <input
                    type="text"
                    value={config.wrapped.phraseOfTheYear.phrase}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        wrapped: {
                          ...prev.wrapped,
                          phraseOfTheYear: {
                            ...prev.wrapped.phraseOfTheYear,
                            phrase: e.target.value,
                          },
                        },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.wrapped.phraseOfTheYear.phrase)}`}
                  />
                </div>
                <div>
                  <FieldLabel label="Phrase Context" value={config.wrapped.phraseOfTheYear.context} />
                  <input
                    type="text"
                    value={config.wrapped.phraseOfTheYear.context}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        wrapped: {
                          ...prev.wrapped,
                          phraseOfTheYear: {
                            ...prev.wrapped.phraseOfTheYear,
                            context: e.target.value,
                          },
                        },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.wrapped.phraseOfTheYear.context)}`}
                  />
                </div>

                <div>
                  <FieldLabel label="Core Memory Title" value={config.wrapped.coreMemory.title} />
                  <input
                    type="text"
                    value={config.wrapped.coreMemory.title}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        wrapped: {
                          ...prev.wrapped,
                          coreMemory: { ...prev.wrapped.coreMemory, title: e.target.value },
                        },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.wrapped.coreMemory.title)}`}
                  />
                </div>
                <div>
                  <FieldLabel label="Core Memory Date" value={config.wrapped.coreMemory.date} />
                  <input
                    type="text"
                    value={config.wrapped.coreMemory.date}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        wrapped: {
                          ...prev.wrapped,
                          coreMemory: { ...prev.wrapped.coreMemory, date: e.target.value },
                        },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.wrapped.coreMemory.date)}`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel label="Core Memory Story" value={config.wrapped.coreMemory.detail} />
                  <textarea
                    rows={3}
                    value={config.wrapped.coreMemory.detail}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        wrapped: {
                          ...prev.wrapped,
                          coreMemory: { ...prev.wrapped.coreMemory, detail: e.target.value },
                        },
                      }))
                    }
                    className={`${TEXTAREA_BASE} ${fieldBorderClass(config.wrapped.coreMemory.detail)}`}
                  />
                </div>

                <div>
                  <FieldLabel label="Comfort Show / Film" value={config.wrapped.comfortShow.title} />
                  <input
                    type="text"
                    value={config.wrapped.comfortShow.title}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        wrapped: {
                          ...prev.wrapped,
                          comfortShow: { ...prev.wrapped.comfortShow, title: e.target.value },
                        },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.wrapped.comfortShow.title)}`}
                  />
                </div>
                <div>
                  <FieldLabel label="Comfort Show Note" value={config.wrapped.comfortShow.note} />
                  <input
                    type="text"
                    value={config.wrapped.comfortShow.note}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        wrapped: {
                          ...prev.wrapped,
                          comfortShow: { ...prev.wrapped.comfortShow, note: e.target.value },
                        },
                      }))
                    }
                    className={`${INPUT_BASE} ${fieldBorderClass(config.wrapped.comfortShow.note)}`}
                  />
                </div>
              </div>

              {/* Top 3 Soundtrack + Square Album Covers */}
              <div className="border-t border-[#f5f2fb]/10 pt-5 space-y-4">
                <h4 className="font-serif-display italic text-lg text-[#f5f2fb]">
                  Top 3 Soundtrack &amp; Album Covers
                </h4>

                <div className="space-y-4">
                  {config.wrapped.topSoundtrack.map((track, idx) => {
                    const localMeta = mediaMeta[track.coverPath];
                    const previewUrl = resolveMediaUrl(track.coverPath);
                    const hasLocal = Boolean(mediaUrls[track.coverPath]);
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl border border-[#f5f2fb]/12 bg-[#f5f2fb]/[0.02] p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                          {/* Cover preview + picker */}
                          <div className="flex items-center gap-3.5">
                            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#f5f2fb]/16 bg-[#14102b] flex items-center justify-center">
                              {hasLocal ? (
                                <img
                                  src={previewUrl}
                                  alt={`Cover preview for track ${idx + 1}`}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span className="font-mono-meta text-xs text-[#f0c169]/70">
                                  0{idx + 1}
                                </span>
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f5f2fb]/55">
                                Track 0{idx + 1} · public/{track.coverPath}
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                <label className="inline-flex min-h-[34px] items-center rounded-lg border border-[#f0c169]/40 bg-[#f0c169]/10 px-3 font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[#f0c169] hover:bg-[#f0c169]/18 transition-colors cursor-pointer">
                                  <span>{busyPath === track.coverPath ? 'Saving...' : hasLocal ? 'Replace cover' : 'Choose cover'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={(e) => {
                                      handleFileAttach(track.coverPath, e.target.files?.[0]);
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                                {hasLocal && (
                                  <button
                                    type="button"
                                    onClick={() => handleFileRemove(track.coverPath)}
                                    className="min-h-[34px] rounded-lg px-2 font-mono-meta text-[10px] text-[#dd8291]/85 hover:text-[#dd8291] cursor-pointer"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                              {localMeta && (
                                <div className="mt-1 truncate font-mono-meta text-[10px] text-[#f5f2fb]/45">
                                  {localMeta.name} ({formatBytes(localMeta.size)})
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <FieldLabel label="Track Title" value={track.title} />
                            <input
                              type="text"
                              value={track.title}
                              onChange={(e) =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  wrapped: {
                                    ...prev.wrapped,
                                    topSoundtrack: prev.wrapped.topSoundtrack.map((t, i) =>
                                      i === idx ? { ...t, title: e.target.value } : t
                                    ),
                                  },
                                }))
                              }
                              className={`${INPUT_BASE} ${fieldBorderClass(track.title)}`}
                            />
                          </div>
                          <div>
                            <FieldLabel label="Artist" value={track.artist} />
                            <input
                              type="text"
                              value={track.artist}
                              onChange={(e) =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  wrapped: {
                                    ...prev.wrapped,
                                    topSoundtrack: prev.wrapped.topSoundtrack.map((t, i) =>
                                      i === idx ? { ...t, artist: e.target.value } : t
                                    ),
                                  },
                                }))
                              }
                              className={`${INPUT_BASE} ${fieldBorderClass(track.artist)}`}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <FieldLabel label="Short Note" value={track.note} />
                            <input
                              type="text"
                              value={track.note}
                              onChange={(e) =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  wrapped: {
                                    ...prev.wrapped,
                                    topSoundtrack: prev.wrapped.topSoundtrack.map((t, i) =>
                                      i === idx ? { ...t, note: e.target.value } : t
                                    ),
                                  },
                                }))
                              }
                              className={`${INPUT_BASE} ${fieldBorderClass(track.note)}`}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DARKROOM HIGHLIGHTS */}
          {activeTab === 'highlights' && (
            <div className="space-y-5" data-testid="curator-panel-highlights">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif-display italic text-xl text-[#f5f2fb]">
                    Darkroom Highlight Frames ({config.highlights.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-[#f5f2fb]/55">
                    Pick photos from your device to preview live in the 3D Polaroid stack, then upload those same images to GitHub.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {onPreviewChapter && (
                    <button
                      type="button"
                      onClick={() => jumpToPreview('highlights')}
                      className="font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f0c169] hover:underline cursor-pointer"
                    >
                      Preview Darkroom &rarr;
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="curator-add-highlight-btn"
                    onClick={addHighlightFrame}
                    className="min-h-[38px] rounded-xl border border-[#f0c169]/40 bg-[#f0c169]/12 px-3.5 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f0c169] hover:bg-[#f0c169]/20 transition-colors cursor-pointer"
                  >
                    + Add Frame
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {config.highlights.map((photo, idx) => {
                  const hasLocal = Boolean(mediaUrls[photo.imagePath]);
                  const localMeta = mediaMeta[photo.imagePath];
                  return (
                    <div
                      key={photo.id}
                      data-testid={`curator-highlight-${idx}`}
                      className="rounded-2xl border border-[#f5f2fb]/12 bg-[#f5f2fb]/[0.02] p-4 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f5f2fb]/[0.08] pb-3">
                        <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#dd8291]">
                          Frame {String(idx + 1).padStart(2, '0')} &middot; public/{photo.imagePath}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveHighlight(idx, -1)}
                            aria-label={`Move frame ${idx + 1} up`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#f5f2fb]/12 text-xs text-[#f5f2fb]/70 hover:text-[#f0c169] disabled:opacity-30 cursor-pointer"
                          >
                            &uarr;
                          </button>
                          <button
                            type="button"
                            disabled={idx === config.highlights.length - 1}
                            onClick={() => moveHighlight(idx, 1)}
                            aria-label={`Move frame ${idx + 1} down`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#f5f2fb]/12 text-xs text-[#f5f2fb]/70 hover:text-[#f0c169] disabled:opacity-30 cursor-pointer"
                          >
                            &darr;
                          </button>
                          {config.highlights.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeHighlight(idx)}
                              aria-label={`Remove frame ${idx + 1}`}
                              className="min-h-[32px] rounded-lg px-2.5 font-mono-meta text-[10px] text-[#dd8291]/80 hover:bg-[#dd8291]/10 hover:text-[#dd8291] cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-[136px_1fr] gap-4 items-start">
                        {/* Thumbnail + Photo Picker */}
                        <div className="flex md:flex-col items-center md:items-stretch gap-3">
                          <div className="relative h-28 w-28 md:h-32 md:w-full shrink-0 overflow-hidden rounded-xl border border-[#f5f2fb]/16 bg-[#120e26] flex items-center justify-center">
                            {hasLocal ? (
                              <img
                                src={resolveMediaUrl(photo.imagePath)}
                                alt={`Preview of frame ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="text-center px-2">
                                <div className="text-lg text-[#f0c169]/75">&#10022;</div>
                                <div className="mt-1 font-mono-meta text-[9px] uppercase tracking-[0.14em] text-[#f5f2fb]/40">
                                  no local file
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="flex-1 md:flex-none space-y-1.5">
                            <label className="flex min-h-[38px] w-full items-center justify-center rounded-xl border border-[#f0c169]/40 bg-[#f0c169]/10 px-3 font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[#f0c169] hover:bg-[#f0c169]/18 transition-colors cursor-pointer text-center">
                              <span>
                                {busyPath === photo.imagePath
                                  ? 'Saving...'
                                  : hasLocal
                                  ? 'Replace photo'
                                  : 'Choose photo'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                data-testid={`curator-highlight-file-${idx}`}
                                className="sr-only"
                                onChange={(e) => {
                                  handleFileAttach(photo.imagePath, e.target.files?.[0]);
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>
                            {hasLocal && (
                              <button
                                type="button"
                                onClick={() => handleFileRemove(photo.imagePath)}
                                className="w-full py-1 font-mono-meta text-[10px] text-[#dd8291]/85 hover:text-[#dd8291] cursor-pointer"
                              >
                                Clear preview
                              </button>
                            )}
                            {localMeta && (
                              <div className="truncate font-mono-meta text-[9px] text-[#f5f2fb]/45">
                                {localMeta.name} · {formatBytes(localMeta.size)}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Metadata Fields */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <FieldLabel label="Location" value={photo.location} />
                            <input
                              type="text"
                              data-testid={`curator-highlight-location-${idx}`}
                              value={photo.location}
                              onChange={(e) =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  highlights: prev.highlights.map((h, i) =>
                                    i === idx ? { ...h, location: e.target.value } : h
                                  ),
                                }))
                              }
                              className={`${INPUT_BASE} ${fieldBorderClass(photo.location)}`}
                            />
                          </div>
                          <div>
                            <FieldLabel label="Date" value={photo.date} />
                            <input
                              type="text"
                              value={photo.date}
                              onChange={(e) =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  highlights: prev.highlights.map((h, i) =>
                                    i === idx ? { ...h, date: e.target.value } : h
                                  ),
                                }))
                              }
                              className={`${INPUT_BASE} ${fieldBorderClass(photo.date)}`}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <FieldLabel label="Backstory Caption (Reverse Side)" value={photo.caption} />
                            <textarea
                              rows={2}
                              value={photo.caption}
                              onChange={(e) =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  highlights: prev.highlights.map((h, i) =>
                                    i === idx ? { ...h, caption: e.target.value } : h
                                  ),
                                }))
                              }
                              className={`${TEXTAREA_BASE} ${fieldBorderClass(photo.caption)}`}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: 2027 BUCKET LIST */}
          {activeTab === 'bucketlist' && (
            <div className="space-y-5" data-testid="curator-panel-bucketlist">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif-display italic text-xl text-[#f5f2fb]">
                    2027 Starter Bucket List ({config.bucketList.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-[#f5f2fb]/55">
                    These starter items seed your shared 2027 list on first run. You and {config.couple.nameB} can also add or check off items anytime inside the capsule.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {onPreviewChapter && (
                    <button
                      type="button"
                      onClick={() => jumpToPreview('bucketlist')}
                      className="font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f0c169] hover:underline cursor-pointer"
                    >
                      Preview Bucket List &rarr;
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="curator-add-bucket-btn"
                    onClick={addBucketSeed}
                    className="min-h-[38px] rounded-xl border border-[#f0c169]/40 bg-[#f0c169]/12 px-3.5 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f0c169] hover:bg-[#f0c169]/20 transition-colors cursor-pointer"
                  >
                    + Add Item
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {config.bucketList.map((item, idx) => {
                  const setAuthor = (who: Identity) =>
                    updateConfig((prev) => ({
                      ...prev,
                      bucketList: prev.bucketList.map((b, i) =>
                        i === idx ? { ...b, addedBy: who } : b
                      ),
                    }));

                  return (
                    <div
                      key={idx}
                      className="flex flex-col sm:flex-row sm:items-center gap-2.5 rounded-2xl border border-[#f5f2fb]/12 bg-[#f5f2fb]/[0.02] p-3"
                    >
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setAuthor(item.addedBy === 'A' ? 'B' : 'A')}
                          aria-label={`Toggle author for bucket list item ${idx + 1}`}
                          className={`min-h-[38px] min-w-[74px] rounded-xl border px-3 font-mono-meta text-[10px] uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                            item.addedBy === 'A'
                              ? 'border-[#f0c169]/45 bg-[#f0c169]/14 text-[#f0c169]'
                              : 'border-[#dd8291]/45 bg-[#dd8291]/14 text-[#dd8291]'
                          }`}
                        >
                          {item.addedBy === 'A' ? config.couple.nameA : config.couple.nameB}
                        </button>
                      </div>

                      <input
                        type="text"
                        value={item.text}
                        aria-label={`Bucket list item ${idx + 1}`}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            bucketList: prev.bucketList.map((b, i) =>
                              i === idx ? { ...b, text: e.target.value } : b
                            ),
                          }))
                        }
                        className={`${INPUT_BASE} flex-1 ${fieldBorderClass(item.text)}`}
                      />

                      <div className="flex items-center justify-end gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveBucketSeed(idx, -1)}
                          aria-label={`Move item ${idx + 1} up`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#f5f2fb]/12 text-xs text-[#f5f2fb]/70 hover:text-[#f0c169] disabled:opacity-30 cursor-pointer"
                        >
                          &uarr;
                        </button>
                        <button
                          type="button"
                          disabled={idx === config.bucketList.length - 1}
                          onClick={() => moveBucketSeed(idx, 1)}
                          aria-label={`Move item ${idx + 1} down`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#f5f2fb]/12 text-xs text-[#f5f2fb]/70 hover:text-[#f0c169] disabled:opacity-30 cursor-pointer"
                        >
                          &darr;
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBucketSeed(idx)}
                          aria-label={`Remove bucket list item ${idx + 1}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#dd8291]/75 hover:bg-[#dd8291]/10 hover:text-[#dd8291] cursor-pointer"
                        >
                          &times;
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 5: SONG, LETTER & GITHUB EXPORT */}
          {activeTab === 'letter' && (
            <div className="space-y-7" data-testid="curator-panel-letter">
              {/* Vinyl Song */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="font-serif-display italic text-xl text-[#f5f2fb]">
                      Vinyl Track &amp; MP3 Audio
                    </h3>
                    <p className="mt-0.5 text-xs text-[#f5f2fb]/55">
                      Attach your MP3 to test real playback on the turntable immediately.
                    </p>
                  </div>
                  {onPreviewChapter && (
                    <button
                      type="button"
                      onClick={() => jumpToPreview('letter')}
                      className="font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f0c169] hover:underline cursor-pointer"
                    >
                      Preview Song &amp; Letter &rarr;
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <FieldLabel label="Song Title" value={config.music.title} />
                    <input
                      type="text"
                      value={config.music.title}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          music: { ...prev.music, title: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.music.title)}`}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Artist" value={config.music.artist} />
                    <input
                      type="text"
                      value={config.music.artist}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          music: { ...prev.music, artist: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.music.artist)}`}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Vinyl Label" value={config.music.sideLabel} />
                    <input
                      type="text"
                      value={config.music.sideLabel}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          music: { ...prev.music, sideLabel: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.music.sideLabel)}`}
                    />
                  </div>
                </div>

                {/* Audio MP3 Picker */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f5f2fb]/12 bg-[#f5f2fb]/[0.025] p-4">
                  <div className="min-w-0">
                    <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f0c169]">
                      MP3 Target · public/{config.music.mp3Path}
                    </div>
                    <div className="mt-1 text-xs text-[#f5f2fb]/65 truncate">
                      {mediaMeta[config.music.mp3Path]
                        ? `Attached: ${mediaMeta[config.music.mp3Path].name} (${formatBytes(
                            mediaMeta[config.music.mp3Path].size
                          )})`
                        : 'No local MP3 attached yet (turntable plays nocturnal vinyl until added)'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex min-h-[38px] items-center rounded-xl border border-[#f0c169]/40 bg-[#f0c169]/12 px-3.5 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f0c169] hover:bg-[#f0c169]/20 transition-colors cursor-pointer">
                      <span>
                        {busyPath === config.music.mp3Path
                          ? 'Saving...'
                          : mediaUrls[config.music.mp3Path]
                          ? 'Replace MP3'
                          : 'Choose MP3'}
                      </span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="sr-only"
                        onChange={(e) => {
                          handleFileAttach(config.music.mp3Path, e.target.files?.[0]);
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                    {mediaUrls[config.music.mp3Path] && (
                      <button
                        type="button"
                        onClick={() => handleFileRemove(config.music.mp3Path)}
                        className="min-h-[38px] rounded-xl px-2.5 font-mono-meta text-[10px] text-[#dd8291] hover:bg-[#dd8291]/10 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Letter Editor */}
              <div className="border-t border-[#f5f2fb]/10 pt-5 space-y-4">
                <h3 className="font-serif-display italic text-xl text-[#f5f2fb]">
                  The 2027 Letter &amp; Invisible-Ink P.S.
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="Letter Eyebrow" value={config.letter.eyebrow} />
                    <input
                      type="text"
                      value={config.letter.eyebrow}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          letter: { ...prev.letter, eyebrow: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.letter.eyebrow)}`}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Salutation" value={config.letter.salutation} />
                    <input
                      type="text"
                      data-testid="curator-letter-salutation"
                      value={config.letter.salutation}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          letter: { ...prev.letter, salutation: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.letter.salutation)}`}
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/60">
                      Letter Paragraphs ({config.letter.paragraphs.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          letter: {
                            ...prev.letter,
                            paragraphs: [...prev.letter.paragraphs, ''],
                          },
                        }))
                      }
                      className="min-h-[34px] rounded-lg border border-[#f5f2fb]/14 bg-[#f5f2fb]/[0.04] px-3 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f0c169] hover:border-[#f0c169]/45 cursor-pointer"
                    >
                      + Add paragraph
                    </button>
                  </div>
                  {config.letter.paragraphs.map((para, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-meta text-[9px] uppercase tracking-[0.16em] text-[#f5f2fb]/42">
                          Paragraph {idx + 1}
                        </span>
                        {config.letter.paragraphs.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateConfig((prev) => ({
                                ...prev,
                                letter: {
                                  ...prev.letter,
                                  paragraphs: prev.letter.paragraphs.filter((_, i) => i !== idx),
                                },
                              }))
                            }
                            className="font-mono-meta text-[10px] text-[#dd8291]/80 hover:text-[#dd8291] cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={3}
                        value={para}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            letter: {
                              ...prev.letter,
                              paragraphs: prev.letter.paragraphs.map((p, i) =>
                                i === idx ? e.target.value : p
                              ),
                            },
                          }))
                        }
                        className={`${TEXTAREA_BASE} ${fieldBorderClass(para)}`}
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="Closing" value={config.letter.closing} />
                    <input
                      type="text"
                      value={config.letter.closing}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          letter: { ...prev.letter, closing: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.letter.closing)}`}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Signature" value={config.letter.signature} />
                    <input
                      type="text"
                      value={config.letter.signature}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          letter: { ...prev.letter, signature: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.letter.signature)}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <FieldLabel
                      label="Hidden Starlight P.S."
                      value={config.letter.secretPS}
                      hint="revealed under the invisible-ink loupe"
                    />
                    <input
                      type="text"
                      value={config.letter.secretPS}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          letter: { ...prev.letter, secretPS: e.target.value },
                        }))
                      }
                      className={`${INPUT_BASE} ${fieldBorderClass(config.letter.secretPS)}`}
                    />
                  </div>
                </div>
              </div>

              {/* Publish to GitHub Export Box */}
              <div
                data-testid="curator-export-panel"
                className="rounded-2xl border border-[#f0c169]/30 bg-gradient-to-br from-[#161030]/90 to-[#090717]/95 p-5 space-y-4"
              >
                <div>
                  <div className="font-mono-meta text-[10px] uppercase tracking-[0.22em] text-[#f0c169]">
                    ready to publish to github pages
                  </div>
                  <h4 className="mt-1 font-serif-display italic text-xl text-[#f5f2fb]">
                    Export &amp; Upload Manifest
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#f5f2fb]/65">
                    1. Download <code className="text-[#f0c169]">config.ts</code> and replace{' '}
                    <code className="text-[#f5f2fb]/85">src/config.ts</code> in your repo.
                    2. Drag your photos, covers, and MP3 into the matching{' '}
                    <code className="text-[#f5f2fb]/85">public/assets/...</code> folders on GitHub.
                    3. In GitHub Settings &rarr; Pages, set Source to <strong>GitHub Actions</strong>.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    data-testid="curator-download-config-btn"
                    onClick={handleDownloadConfig}
                    className="min-h-[42px] rounded-xl bg-[#f0c169] px-4 py-2 text-xs font-semibold text-[#05040d] hover:brightness-105 active:scale-[0.985] transition-all cursor-pointer"
                  >
                    Download config.ts
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyConfig}
                    className="min-h-[42px] rounded-xl border border-[#f5f2fb]/18 bg-[#f5f2fb]/[0.05] px-4 py-2 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f5f2fb]/85 hover:border-[#f0c169]/45 hover:text-[#f0c169] transition-colors cursor-pointer"
                  >
                    Copy config.ts
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadChecklist}
                    className="min-h-[42px] rounded-xl border border-[#f5f2fb]/18 bg-[#f5f2fb]/[0.05] px-4 py-2 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f5f2fb]/85 hover:border-[#f0c169]/45 hover:text-[#f0c169] transition-colors cursor-pointer"
                  >
                    Download Checklist
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyChecklist}
                    className="min-h-[42px] rounded-xl border border-[#f5f2fb]/14 bg-transparent px-3.5 py-2 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f5f2fb]/65 hover:text-[#f5f2fb] transition-colors cursor-pointer"
                  >
                    Copy Checklist
                  </button>
                </div>

                {/* Exact Media Paths Checklist */}
                <div className="border-t border-[#f5f2fb]/10 pt-3.5 space-y-1.5">
                  <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#f5f2fb]/50">
                    Exact Repository Media Paths ({readiness.mediaSlots.length})
                  </div>
                  <div className="divide-y divide-[#f5f2fb]/[0.06] rounded-xl border border-[#f5f2fb]/10 bg-[#070512]/70 px-3">
                    {readiness.mediaSlots.map((slot) => (
                      <div
                        key={slot.assetPath}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 font-mono-meta text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="text-[#f5f2fb]/90">{slot.publicUploadPath}</span>
                          <span className="ml-2 text-[10px] text-[#f5f2fb]/45">{slot.label}</span>
                        </div>
                        <span
                          className={`text-[10px] ${
                            slot.attachedLocally ? 'text-[#f0c169]' : 'text-[#f5f2fb]/35'
                          }`}
                        >
                          {slot.attachedLocally
                            ? `previewed (${attachedMediaNames[slot.assetPath]})`
                            : 'not previewed yet'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar */}
        <footer className="shrink-0 border-t border-[#f5f2fb]/10 bg-[#080614]/95 px-4 py-3 sm:px-7 sm:py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 shrink-0">
            {hasDraft ? (
              confirmReset ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="curator-confirm-reset-btn"
                    onClick={handleResetConfirm}
                    className="min-h-[40px] rounded-xl border border-[#dd8291]/60 bg-[#dd8291]/18 px-3 font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[#dd8291] cursor-pointer whitespace-nowrap"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[40px] px-1.5 font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[#f5f2fb]/55 hover:text-[#f5f2fb] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="curator-reset-btn"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[40px] rounded-xl border border-[#f5f2fb]/14 px-3 font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[#f5f2fb]/60 hover:border-[#dd8291]/45 hover:text-[#dd8291] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="sm:hidden">Reset</span>
                  <span className="hidden sm:inline">Reset draft</span>
                </button>
              )
            ) : (
              <span className="hidden sm:inline font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f5f2fb]/38">
                synced with config.ts
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              data-testid="curator-preview-btn"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-[#f5f2fb]/18 bg-[#f5f2fb]/[0.05] px-3 sm:px-4 font-mono-meta text-[10px] sm:text-[11px] uppercase tracking-[0.12em] text-[#f5f2fb]/88 hover:border-[#f0c169]/45 hover:text-[#f0c169] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="sm:hidden">Preview</span>
              <span className="hidden sm:inline">Preview capsule</span>
            </button>
            <button
              type="button"
              data-testid="curator-footer-download-btn"
              onClick={handleDownloadConfig}
              className="min-h-[42px] rounded-xl bg-[#f0c169] px-3.5 sm:px-5 text-xs sm:text-sm font-semibold text-[#05040d] shadow-[0_6px_20px_rgba(240,193,105,0.22)] hover:brightness-105 active:scale-[0.985] transition-all cursor-pointer whitespace-nowrap"
            >
              <span className="sm:hidden">Export config.ts</span>
              <span className="hidden sm:inline">Download config.ts</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
