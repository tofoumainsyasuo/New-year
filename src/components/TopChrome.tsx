import React, { useEffect, useRef, useState } from 'react';
import { useCapsuleConfig } from '../context/CapsuleConfigContext';
import type { ChapterId, Identity, PresenceMember } from '../types';

interface TopChromeProps {
  activeChapter: ChapterId;
  identity: Identity | null;
  soundEnabled: boolean;
  dataSource: 'live' | 'fallback';
  isReplaying: boolean;
  isLockedCountdown?: boolean;
  partnerPresence?: PresenceMember | null;
  partnerIdentity?: Identity | null;
  onSendShootingStar: () => void;
  onNavigate: (chapter: ChapterId) => void;
  onReplaySky: () => void;
  onExportSky: () => void;
  onOpenIdentityModal: () => void;
  onToggleSound: () => void;
}

const CHAPTER_PILLS: Array<{ id: ChapterId; digit: string; title: string }> = [
  { id: 'wrapped', digit: '2', title: '2026 wrapped' },
  { id: 'highlights', digit: '0', title: 'highlights' },
  { id: 'bucketlist', digit: '2', title: 'bucket list' },
  { id: 'letter', digit: '7', title: 'song & letter' },
];

const CHAPTER_STATUS_LABELS: Record<ChapterId, string> = {
  hub: 'in 2027 hub',
  wrapped: 'in 2026 wrapped',
  highlights: 'viewing highlights',
  bucketlist: 'in 2027 wishes',
  letter: 'reading the letter',
};

export const TopChrome: React.FC<TopChromeProps> = ({
  activeChapter,
  identity,
  soundEnabled,
  dataSource,
  isReplaying,
  isLockedCountdown = false,
  partnerPresence = null,
  partnerIdentity = null,
  onSendShootingStar,
  onNavigate,
  onReplaySky,
  onExportSky,
  onOpenIdentityModal,
  onToggleSound,
}) => {
  const { nameFor } = useCapsuleConfig();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const partnerOnline = Boolean(
    partnerPresence?.online &&
      partnerIdentity &&
      Date.now() - partnerPresence.updatedAt < 60000
  );
  const partnerName = partnerIdentity ? nameFor(partnerIdentity) : '';
  const partnerActivity = partnerPresence
    ? partnerPresence.stage === 'countdown'
      ? 'waiting for midnight'
      : partnerPresence.stage === 'portal'
      ? partnerPresence.holdingPortal
        ? 'holding the portal'
        : 'at the 2027 portal'
      : CHAPTER_STATUS_LABELS[partnerPresence.chapter] || 'looking at our sky'
    : '';

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!menuOpen) return;
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        btnRef.current &&
        !btnRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuOpen) setMenuOpen(false);
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <>
      <div className="top-scrim" aria-hidden="true" />

      {/* Top-Left Floating Glass Navigation */}
      <nav
        aria-label="Capsule navigation"
        className={`fixed top-4 left-4 z-30 flex items-center gap-1.5 sm:gap-2 transition-opacity duration-300 ${
          isReplaying ? 'opacity-25 pointer-events-none' : 'opacity-100'
        }`}
      >
        {!isLockedCountdown && activeChapter !== 'hub' && (
          <>
            <button
              type="button"
              onClick={() => onNavigate('hub')}
              className="glass-pill min-h-[38px] rounded-full px-3.5 py-1.5 font-mono-meta text-[11px] tracking-[0.06em] text-[#f5f2fb]/75 transition-colors hover:bg-[#100c26]/85 hover:text-[#f5f2fb] whitespace-nowrap cursor-pointer"
            >
              &larr; 2027
            </button>

            <div
              className="glass-pill flex items-center rounded-full p-1 gap-0.5"
              role="group"
              aria-label="Quick chapter switcher"
            >
              {CHAPTER_PILLS.map((ch) => {
                const isActive = activeChapter === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    aria-label={`Open ${ch.title}`}
                    aria-current={isActive ? 'page' : undefined}
                    title={ch.title}
                    onClick={() => onNavigate(ch.id)}
                    className={`min-h-[30px] min-w-[30px] rounded-full px-2 font-serif-display italic text-sm transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#f0c169]/20 text-[#f0c169] font-semibold'
                        : 'text-[#f5f2fb]/55 hover:text-[#f5f2fb] hover:bg-white/5'
                    }`}
                  >
                    {ch.digit}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </nav>

      {/* Live Twin-Star Co-Viewing Pill (appears only when the other person is viewing right now) */}
      {partnerOnline && (
        <button
          type="button"
          data-testid="live-presence-btn"
          onClick={onSendShootingStar}
          title={`Tap to send a live shooting star across ${partnerName}'s sky`}
          className="fixed top-4 right-16 z-30 flex min-h-[40px] max-w-[calc(100vw-11rem)] items-center gap-2 rounded-full glass-pill px-3.5 py-1.5 text-left transition-all hover:border-[#f0c169]/45 hover:bg-[#100c26]/85 active:scale-[0.98] cursor-pointer"
        >
          <span className="inline-flex items-center -space-x-1 shrink-0" aria-hidden="true">
            <span className="text-[11px] text-[#f0c169]">&#10022;</span>
            <span className="text-[11px] text-[#dd8291]">&#10022;</span>
          </span>
          <span className="truncate font-mono-meta text-[10px] tracking-[0.06em] text-[#f5f2fb]/82">
            <span className={partnerIdentity === 'B' ? 'text-[#dd8291]' : 'text-[#f0c169]'}>
              {partnerName}
            </span>
            <span className="hidden sm:inline text-[#f5f2fb]/55"> · {partnerActivity}</span>
            <span className="sm:hidden text-[#f5f2fb]/55"> · send star</span>
          </span>
        </button>
      )}

      {/* Top-Right Circular ⋯ Menu Button */}
      <button
        ref={btnRef}
        type="button"
        aria-label="More options"
        aria-expanded={menuOpen}
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((prev) => !prev);
        }}
        className="fixed top-4 right-4 z-30 flex h-10 w-10 items-center justify-center rounded-full glass-pill text-[#f5f2fb]/75 transition-colors hover:bg-[#100c26]/85 hover:text-[#f5f2fb] cursor-pointer"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="3" cy="8" r="1.4" fill="currentColor" />
          <circle cx="8" cy="8" r="1.4" fill="currentColor" />
          <circle cx="13" cy="8" r="1.4" fill="currentColor" />
        </svg>
      </button>

      {/* Dual-Border Glass Menu Panel */}
      <div
        ref={menuRef}
        role="menu"
        aria-label="Capsule options"
        className={`fixed top-16 right-4 z-30 w-60 rounded-2xl p-1.5 glass-menu transition-all duration-150 ${
          menuOpen
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 -translate-y-1.5 pointer-events-none'
        }`}
      >
        {!isLockedCountdown && (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onReplaySky();
              }}
              className="flex w-full min-h-[40px] items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-[#f5f2fb]/90 hover:bg-[#f5f2fb]/[0.07] transition-colors cursor-pointer"
            >
              <span>Replay 2026 sky</span>
              <span className="text-xs text-[#f0c169]" aria-hidden="true">
                &#10022;
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onExportSky();
              }}
              className="flex w-full min-h-[40px] items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-[#f5f2fb]/90 hover:bg-[#f5f2fb]/[0.07] transition-colors cursor-pointer"
            >
              <span>Save 2026 sky as PNG</span>
            </button>
          </>
        )}

        <button
          type="button"
          role="menuitem"
          data-testid="menu-send-shooting-star"
          onClick={() => {
            setMenuOpen(false);
            onSendShootingStar();
          }}
          className="flex w-full min-h-[40px] items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-[#f5f2fb]/90 hover:bg-[#f5f2fb]/[0.07] transition-colors cursor-pointer"
        >
          <span>Send a shooting star</span>
          <span className="text-xs text-[#dd8291]" aria-hidden="true">
            &#10022;
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setMenuOpen(false);
            onOpenIdentityModal();
          }}
          className="flex w-full min-h-[40px] items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-[#f5f2fb]/90 hover:bg-[#f5f2fb]/[0.07] transition-colors cursor-pointer"
        >
          <span>Switch identity</span>
          <span
            className={`font-mono-meta text-[11px] ${
              identity === 'B' ? 'text-[#dd8291]' : 'text-[#f0c169]'
            }`}
          >
            {identity ? nameFor(identity) : 'Choose'}
          </span>
        </button>

        <div className="flex w-full min-h-[40px] items-center justify-between rounded-xl px-3 py-2 text-sm text-[#f5f2fb]/90">
          <span>Sound</span>
          <button
            type="button"
            role="switch"
            aria-checked={soundEnabled}
            aria-label="Toggle sound"
            onClick={onToggleSound}
            className={`relative h-5 w-9 rounded-full transition-colors cursor-pointer ${
              soundEnabled ? 'bg-[#f0c169]' : 'bg-[#f5f2fb]/15'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-[#f5f2fb] transition-transform ${
                soundEnabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {dataSource === 'fallback' && (
          <div className="mt-1 border-t border-[#f5f2fb]/[0.08] px-3 py-2 font-mono-meta text-[10px] tracking-wide text-[#f5f2fb]/40">
            preview archive · local saves active
          </div>
        )}
      </div>
    </>
  );
};

interface IdentityModalProps {
  open: boolean;
  canDismiss: boolean;
  onSelect: (who: Identity) => void;
  onClose: () => void;
}

export const IdentityModal: React.FC<IdentityModalProps> = ({
  open,
  canDismiss,
  onSelect,
  onClose,
}) => {
  const { config } = useCapsuleConfig();
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="identity-modal-title"
      onClick={(e) => {
        if (canDismiss && e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05040d]/75 p-5 backdrop-blur-md"
    >
      <div className="w-full max-w-sm rounded-3xl p-6 glass-menu animate-stage-enter">
        <div className="flex items-center justify-between">
          <h2
            id="identity-modal-title"
            className="font-serif-display italic text-xl font-medium text-[#f5f2fb]"
          >
            which one are you?
          </h2>
          {canDismiss && (
            <button
              type="button"
              aria-label="Close identity modal"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#f5f2fb]/60 hover:bg-white/5 hover:text-[#f5f2fb] cursor-pointer"
            >
              &times;
            </button>
          )}
        </div>

        <p className="mt-2 text-sm text-[#f5f2fb]/60">
          So your 2027 goals and stars glow in the right color.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onSelect('A')}
            className="min-h-[54px] rounded-2xl border border-[#f5f2fb]/14 bg-[#f5f2fb]/[0.05] px-4 py-3 text-base font-semibold text-[#f0c169] transition-all hover:border-[#f0c169]/45 hover:bg-[#f0c169]/10 active:scale-[0.98] cursor-pointer"
          >
            {config.couple.nameA}
          </button>
          <button
            type="button"
            onClick={() => onSelect('B')}
            className="min-h-[54px] rounded-2xl border border-[#f5f2fb]/14 bg-[#f5f2fb]/[0.05] px-4 py-3 text-base font-semibold text-[#dd8291] transition-all hover:border-[#dd8291]/45 hover:bg-[#dd8291]/10 active:scale-[0.98] cursor-pointer"
          >
            {config.couple.nameB}
          </button>
        </div>
      </div>
    </div>
  );
};
