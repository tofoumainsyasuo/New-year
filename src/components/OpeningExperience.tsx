import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCapsuleConfig } from '../context/CapsuleConfigContext';
import type { OpeningStage, PresenceMember } from '../types';
import { computeCountdown, getMoonPhaseInfo } from '../utils/skyMath';
import { soundEngine } from '../utils/soundEngine';

interface OpeningExperienceProps {
  stage: OpeningStage;
  partnerPresence?: PresenceMember | null;
  partnerName?: string;
  onHoldingChange?: (holding: boolean) => void;
  onSendShootingStar?: () => void;
  onAdvanceStage: (next: OpeningStage) => void;
  onIgniteBurst: (cx: number, cy: number) => void;
  onCelebrationWave?: (cx: number, cy: number) => void;
  onPortalTension?: (charge: number, anchorX?: number, anchorY?: number) => void;
  onForm2027?: (active: boolean) => void;
  onEnterHub: (withReplay: boolean) => void;
  onFirstUserGesture: () => void;
}

export const OpeningExperience: React.FC<OpeningExperienceProps> = ({
  stage,
  partnerPresence = null,
  partnerName = '',
  onHoldingChange,
  onSendShootingStar,
  onAdvanceStage,
  onIgniteBurst,
  onCelebrationWave,
  onPortalTension,
  onForm2027,
  onEnterHub,
  onFirstUserGesture,
}) => {
  const { config } = useCapsuleConfig();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [charge, setCharge] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [ignited, setIgnited] = useState(false);
  const [introUnfolded, setIntroUnfolded] = useState(false);

  const chargeRef = useRef(0);
  const holdingRef = useRef(false);
  const autoChargingRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const lastPulseRef = useRef(0);
  const secretTapCountRef = useRef(0);
  const secretTapTimerRef = useRef<number | null>(null);

  const moonInfo = useMemo(() => getMoonPhaseInfo(new Date(nowMs)), [Math.floor(nowMs / 60000)]);

  const formattedUnlockTarget = useMemo(() => {
    const parsed = new Date(config.unlockDate);
    if (Number.isNaN(parsed.getTime())) return 'JAN 1, 2027 · 12:00 AM';
    const datePart = parsed
      .toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
      .toUpperCase();
    const timePart = parsed
      .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      .toUpperCase();
    return `${datePart} · ${timePart}`;
  }, [config.unlockDate]);

  // Live 1-second countdown ticker — unlocks automatically the exact second midnight arrives
  useEffect(() => {
    if (stage !== 'countdown') return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (computeCountdown(config.unlockDate, t).isUnlocked) {
        soundEngine.playFinaleChord();
        onCelebrationWave?.(window.innerWidth / 2, window.innerHeight / 2);
        onAdvanceStage('portal');
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, config.unlockDate, onAdvanceStage, onCelebrationWave]);

  useEffect(() => {
    return () => {
      if (secretTapTimerRef.current) window.clearTimeout(secretTapTimerRef.current);
    };
  }, []);

  const handleSecretEmblemTap = () => {
    secretTapCountRef.current += 1;
    if (secretTapTimerRef.current) window.clearTimeout(secretTapTimerRef.current);
    if (secretTapCountRef.current >= 5) {
      secretTapCountRef.current = 0;
      onFirstUserGesture();
      soundEngine.playChime();
      onAdvanceStage('portal');
      return;
    }
    secretTapTimerRef.current = window.setTimeout(() => {
      secretTapCountRef.current = 0;
    }, 2400);
  };

  // Calm editorial sheet reveal when entering 'intro'
  useEffect(() => {
    if (stage !== 'intro') {
      setIntroUnfolded(false);
      return;
    }
    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setIntroUnfolded(true);
        soundEngine.playPaperWhoosh();
      });
    });
    return () => cancelAnimationFrame(raf1);
  }, [stage]);

  // Smooth press-and-hold OR tap ignition progress loop
  useEffect(() => {
    if (stage !== 'portal' || ignited) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(50, now - lastTime) / 1000;
      lastTime = now;

      if (holdingRef.current || autoChargingRef.current) {
        const duoBoost =
          partnerPresence?.online && partnerPresence.holdingPortal && !autoChargingRef.current
            ? 1.28
            : 1;
        const rate = (autoChargingRef.current ? 1.55 : 1.05) * duoBoost;
        chargeRef.current = Math.min(1, chargeRef.current + dt * rate);
        setCharge(chargeRef.current);
        const btnRect = buttonRef.current?.getBoundingClientRect();
        const anchorX = btnRect ? btnRect.left + btnRect.width / 2 : undefined;
        const anchorY = btnRect ? btnRect.top + btnRect.height / 2 : undefined;
        onPortalTension?.(chargeRef.current, anchorX, anchorY);

        if (now - lastPulseRef.current > 210) {
          lastPulseRef.current = now;
          soundEngine.playChargePulse(chargeRef.current);
          if (anchorX !== undefined && anchorY !== undefined) {
            onIgniteBurst(anchorX, anchorY);
          }
        }

        if (chargeRef.current >= 1) {
          holdingRef.current = false;
          autoChargingRef.current = false;
          setIsHolding(false);
          setIgnited(true);
          onPortalTension?.(0);
          onForm2027?.(true);
          soundEngine.playFinaleChord();
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([16, 36, 26]);
          }
          if (anchorX !== undefined && anchorY !== undefined) {
            if (onCelebrationWave) {
              onCelebrationWave(anchorX, anchorY);
            } else {
              onIgniteBurst(anchorX, anchorY);
            }
          }
          window.setTimeout(() => {
            onForm2027?.(false);
            onAdvanceStage('intro');
          }, 1450);
          return;
        }
      } else if (chargeRef.current > 0) {
        chargeRef.current = Math.max(0, chargeRef.current - dt * 1.4);
        setCharge(chargeRef.current);
        const btnRect = buttonRef.current?.getBoundingClientRect();
        onPortalTension?.(
          chargeRef.current,
          btnRect ? btnRect.left + btnRect.width / 2 : undefined,
          btnRect ? btnRect.top + btnRect.height / 2 : undefined
        );
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [stage, ignited, onAdvanceStage, onIgniteBurst, onCelebrationWave, onPortalTension, onForm2027]);

  const handlePressStart = () => {
    onFirstUserGesture();
    if (ignited) return;
    holdingRef.current = true;
    setIsHolding(true);
    onHoldingChange?.(true);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
  };

  const handlePressEnd = () => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setIsHolding(false);
    onHoldingChange?.(false);
    // Support effortless single tap as well as press-and-hold
    if (chargeRef.current > 0.01 && chargeRef.current < 0.35 && !ignited) {
      autoChargingRef.current = true;
    }
  };

  const handleKeyboardIgnite = () => {
    onFirstUserGesture();
    if (ignited) return;
    autoChargingRef.current = true;
  };

  const countdown = computeCountdown(config.unlockDate, nowMs);
  const [hoursStr = '00', minutesStr = '00', secondsStr = '00'] =
    countdown.formattedHHMMSS.split(':');

  const ringRadius = 60;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - charge);

  if (stage === 'countdown') {
    const blocks = [
      { value: hoursStr, label: 'hours' },
      { value: minutesStr, label: 'minutes' },
      { value: secondsStr, label: 'seconds' },
    ];

    return (
      <section
        data-testid="opening-countdown"
        className="relative z-10 flex min-h-[100svh] flex-col items-center justify-center px-5 py-16 text-center"
      >
        <div className="max-w-md w-full animate-stage-enter">
          {/* Precision astrolabe reticle emblem (discreet 5-tap preview shortcut for Inno) */}
          <div
            data-testid="countdown-emblem"
            onClick={handleSecretEmblemTap}
            className="mx-auto mb-5 relative flex h-11 w-11 items-center justify-center select-none"
          >
            <svg viewBox="0 0 44 44" className="h-full w-full" aria-hidden="true">
              <circle cx="22" cy="22" r="19" fill="none" stroke="rgba(245,242,251,0.16)" strokeWidth="0.9" />
              <line x1="22" y1="0" x2="22" y2="5" stroke="#f0c169" strokeWidth="1" opacity="0.85" />
              <line x1="22" y1="39" x2="22" y2="44" stroke="#dd8291" strokeWidth="1" opacity="0.85" />
              <line x1="0" y1="22" x2="5" y2="22" stroke="rgba(245,242,251,0.28)" strokeWidth="0.9" />
              <line x1="39" y1="22" x2="44" y2="22" stroke="rgba(245,242,251,0.28)" strokeWidth="0.9" />
            </svg>
            <span aria-hidden="true" className="absolute text-sm text-[#f0c169]">
              &#10022;
            </span>
          </div>

          <div className="font-mono-meta text-[11px] uppercase tracking-[0.26em] text-[#f5f2fb]/50">
            our sky · sealed until midnight
          </div>

          <h1 className="mt-3.5 font-serif-display text-3xl sm:text-4xl font-medium leading-tight tracking-[-0.015em] text-[#f5f2fb]">
            Waiting for <span className="italic font-semibold text-[#f0c169]">2027</span>.
          </h1>

          <div
            aria-label="Time remaining until 2027"
            className="mt-8 glass-card-luminous rounded-2xl px-4 py-6 sm:px-6 sm:py-7"
          >
            {countdown.days > 0 && (
              <div className="mb-4 font-mono-meta text-[10px] uppercase tracking-[0.22em] text-[#dd8291]/90">
                {countdown.days} {countdown.days === 1 ? 'day' : 'days'} remaining
              </div>
            )}

            {/* Architectural 3-column numeral readout */}
            <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-1.5 sm:gap-2.5">
              {blocks.map((block, idx) => (
                <React.Fragment key={block.label}>
                  <div className="rounded-xl border border-[#f5f2fb]/10 bg-[#080614]/75 px-2 py-3.5 sm:px-3 sm:py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                    <div className="font-mono-meta text-3xl sm:text-[2.45rem] leading-none font-medium tracking-[0.04em] text-[#f5f2fb] tabular-nums">
                      {block.value}
                    </div>
                    <div className="mt-2 font-mono-meta text-[9px] sm:text-[10px] uppercase tracking-[0.2em] text-[#f5f2fb]/42">
                      {block.label}
                    </div>
                  </div>
                  {idx < blocks.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="font-mono-meta text-lg sm:text-xl text-[#f5f2fb]/28 select-none pb-4"
                    >
                      :
                    </span>
                  )}
                </React.Fragment>
              ))}
            </div>

            <div className="mt-5 pt-4 border-t border-[#f5f2fb]/[0.07] flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-mono-meta text-[10px] uppercase tracking-[0.16em] text-[#f5f2fb]/45">
              <span>{formattedUnlockTarget}</span>
              <span aria-hidden="true" className="text-[#f0c169]/55">
                &middot;
              </span>
              <span className="text-[#f5f2fb]/60">
                {moonInfo.name} · {moonInfo.illuminationPct}%
              </span>
            </div>
          </div>

          <p className="mt-6 text-sm text-[#f5f2fb]/60 leading-relaxed max-w-[34ch] mx-auto">
            To what went by and what's to come, and since I know you're nosy, you can't open it till midnight :&gt;
          </p>

          <div className="mt-5 inline-flex items-center gap-2 font-mono-meta text-[10px] uppercase tracking-[0.22em] text-[#f0c169]/65">
            <span aria-hidden="true">&#10022;</span>
            <span>to my beautiful wife</span>
            <span aria-hidden="true">&#10022;</span>
          </div>

          {partnerPresence?.online && partnerName && (
            <div className="mt-5">
              <button
                type="button"
                onClick={onSendShootingStar}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#dd8291]/32 bg-[#dd8291]/[0.08] px-4 py-1.5 font-mono-meta text-[10px] tracking-[0.12em] text-[#f5f2fb]/82 hover:border-[#f0c169]/55 hover:text-[#f0c169] transition-colors cursor-pointer"
              >
                <span className="text-[#dd8291]" aria-hidden="true">
                  &#10022;
                </span>
                <span>{partnerName} is waiting with you · send a shooting star</span>
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  if (stage === 'portal') {
    const isCharging = isHolding || charge > 0.04;
    const partnerHereAtPortal = Boolean(
      partnerPresence?.online && Date.now() - partnerPresence.updatedAt < 60000
    );
    const partnerHolding = Boolean(partnerHereAtPortal && partnerPresence?.holdingPortal);

    return (
      <section
        data-testid="opening-portal"
        className="relative z-10 flex min-h-[100svh] flex-col items-center justify-center px-6 py-16 text-center"
      >
        <div className="max-w-md w-full animate-stage-enter flex flex-col items-center">
          <div className="font-mono-meta text-[11px] uppercase tracking-[0.26em] text-[#f5f2fb]/50">
            our sky · 2027 capsule
          </div>

          <h1 className="mt-4 font-serif-display text-3xl sm:text-5xl font-medium leading-[1.15] tracking-[-0.015em] text-[#f5f2fb]">
            Ready for <span className="italic font-semibold text-[#f0c169]">2027</span>?
          </h1>

          <div className="mt-11 relative flex items-center justify-center">
            {/* Restrained optical halo expanding strictly with charge */}
            <div
              className="pointer-events-none absolute h-52 w-52 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(240,193,105,0.18) 0%, rgba(221,130,145,0.08) 46%, transparent 72%)',
                transform: `scale(${ignited ? 1.85 : 0.92 + charge * 0.45})`,
                opacity: ignited ? 0 : 0.65 + charge * 0.35,
                transition: ignited
                  ? 'transform 0.62s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.62s ease'
                  : 'transform 0.16s ease-out, opacity 0.2s ease-out',
              }}
            />

            {/* Precision astronomical reticle — contracts subtly toward center as charge builds */}
            <svg
              aria-hidden="true"
              viewBox="0 0 212 212"
              className={`pointer-events-none absolute h-[212px] w-[212px] transition-all duration-500 ${
                ignited ? 'opacity-0 scale-115' : 'opacity-100'
              }`}
              style={{
                transform: ignited ? undefined : `scale(${(1 - charge * 0.08).toFixed(3)})`,
              }}
            >
              <circle
                cx="106"
                cy="106"
                r="92"
                fill="none"
                stroke={
                  partnerHolding
                    ? 'rgba(221,130,145,0.68)'
                    : isCharging
                    ? 'rgba(240,193,105,0.34)'
                    : 'rgba(245,242,251,0.11)'
                }
                strokeWidth={partnerHolding ? '1.5' : '0.85'}
                style={{ transition: 'stroke 0.25s ease, stroke-width 0.25s ease' }}
              />
              {/* Binary second-star orbit when partner is live on the portal */}
              {partnerHereAtPortal && (
                <circle
                  cx="106"
                  cy="106"
                  r="100"
                  fill="none"
                  stroke={partnerHolding ? 'rgba(221,130,145,0.58)' : 'rgba(221,130,145,0.26)'}
                  strokeWidth={partnerHolding ? '1.2' : '0.75'}
                  strokeDasharray="3 5"
                />
              )}
              {/* Fine cardinal meridian ticks */}
              <line x1="106" y1="6" x2="106" y2="18" stroke="#f0c169" strokeWidth="1.1" opacity={isCharging ? 0.95 : 0.55} />
              <line x1="106" y1="194" x2="106" y2="206" stroke="#dd8291" strokeWidth="1.1" opacity={isCharging ? 0.95 : 0.55} />
              <line x1="6" y1="106" x2="18" y2="106" stroke="rgba(245,242,251,0.24)" strokeWidth="0.9" />
              <line x1="194" y1="106" x2="206" y2="106" stroke="rgba(245,242,251,0.24)" strokeWidth="0.9" />
              {/* Diagonal hairlines */}
              <line x1="37" y1="37" x2="43" y2="43" stroke="rgba(245,242,251,0.14)" strokeWidth="0.8" />
              <line x1="175" y1="37" x2="169" y2="43" stroke="rgba(245,242,251,0.14)" strokeWidth="0.8" />
              <line x1="37" y1="175" x2="43" y2="169" stroke="rgba(245,242,251,0.14)" strokeWidth="0.8" />
              <line x1="175" y1="175" x2="169" y2="169" stroke="rgba(245,242,251,0.14)" strokeWidth="0.8" />
            </svg>

            {/* Clean luminous veil on ignition */}
            {ignited && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute h-56 w-56 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(245,242,251,0.42) 0%, rgba(240,193,105,0.24) 38%, transparent 72%)',
                  animation: 'stageEnter 0.6s ease-out reverse forwards',
                }}
              />
            )}

            <button
              ref={buttonRef}
              type="button"
              aria-label="Ignite 2027 capsule"
              onPointerDown={handlePressStart}
              onPointerUp={handlePressEnd}
              onPointerLeave={() => {
                if (holdingRef.current) {
                  holdingRef.current = false;
                  setIsHolding(false);
                }
              }}
              onPointerCancel={() => {
                holdingRef.current = false;
                setIsHolding(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleKeyboardIgnite();
                }
              }}
              onContextMenu={(e) => e.preventDefault()}
              className={`relative flex h-36 w-36 items-center justify-center rounded-full border border-[#f5f2fb]/18 bg-[#0b081b]/76 backdrop-blur-xl transition-all duration-300 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f0c169] shadow-[0_14px_42px_rgba(5,4,13,0.68),inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-[#f0c169]/38 ${
                isHolding ? 'scale-[0.97]' : ''
              } ${ignited ? 'scale-105 opacity-0 duration-500' : ''}`}
              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
            >
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
                viewBox="0 0 144 144"
                aria-hidden="true"
              >
                <circle
                  cx="72"
                  cy="72"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(245,242,251,0.10)"
                  strokeWidth="1.25"
                />
                <circle
                  cx="72"
                  cy="72"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#igniteGrad)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={strokeDashoffset}
                />
                <defs>
                  <linearGradient id="igniteGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#f0c169" />
                    <stop offset="100%" stopColor="#dd8291" />
                  </linearGradient>
                </defs>
              </svg>

              <span
                className="select-none text-[2.6rem] leading-none text-[#f0c169] transition-all duration-200"
                style={{
                  filter: `drop-shadow(0 0 ${10 + charge * 14}px rgba(240,193,105,${0.32 + charge * 0.45}))`,
                }}
                aria-hidden="true"
              >
                &#10022;
              </span>
            </button>
          </div>

          <p className="mt-10 font-mono-meta text-[11px] uppercase tracking-[0.2em] text-[#f5f2fb]/48">
            {ignited
              ? 'opening 2027'
              : partnerHolding && isHolding
              ? `holding together with ${partnerName}`
              : partnerHolding
              ? `${partnerName} is holding · hold to open together`
              : isHolding
              ? 'hold to unlock'
              : partnerHereAtPortal && partnerName
              ? `${partnerName} is here · press & hold together`
              : 'press & hold · or tap'}
          </p>
        </div>
      </section>
    );
  }

  // Stage === 'intro': Architectural linen-paper welcome note
  return (
    <section
      data-testid="opening-intro"
      className="relative z-10 flex min-h-[100svh] flex-col items-center justify-center px-5 py-16"
    >
      <div className="w-full max-w-lg">
        <div
          className={`origami-sheet paper-crease glass-card-luminous rounded-2xl px-7 py-9 sm:px-11 sm:py-11 text-center ${
            introUnfolded ? 'origami-unfolded' : 'origami-folded'
          }`}
        >
          {/* Minimal hairline emblem */}
          <div className="mb-5 flex items-center justify-center gap-3" aria-hidden="true">
            <span className="h-[1px] w-10 bg-gradient-to-r from-transparent to-[#f5f2fb]/22" />
            <span className="text-xs text-[#f0c169]/85">&#10022;</span>
            <span className="h-[1px] w-10 bg-gradient-to-l from-transparent to-[#f5f2fb]/22" />
          </div>

          <div className="font-mono-meta text-[10px] uppercase tracking-[0.26em] text-[#f0c169]/80">
            {config.introNote.eyebrow}
          </div>

          <h1 className="mt-4 font-serif-display italic text-2xl sm:text-[1.9rem] font-medium leading-snug text-[#f5f2fb]">
            {config.introNote.heading}
          </h1>

          <div className="mt-6 space-y-4 text-sm sm:text-[15px] leading-[1.75] text-[#f5f2fb]/74">
            {config.introNote.paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>

          <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playChime();
                onEnterHub(false);
              }}
              className="w-full sm:w-auto min-h-[46px] rounded-full bg-[#f0c169] px-7 py-2.5 text-sm font-semibold text-[#05040d] shadow-[0_8px_24px_rgba(240,193,105,0.22)] transition-all duration-200 hover:brightness-105 active:scale-[0.985] cursor-pointer"
            >
              {config.introNote.ctaLabel}
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playChime();
                onEnterHub(true);
              }}
              className="w-full sm:w-auto min-h-[46px] rounded-full border border-[#f5f2fb]/16 bg-[#f5f2fb]/[0.03] px-5 py-2.5 font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[#f5f2fb]/76 transition-colors hover:border-[#f5f2fb]/30 hover:text-[#f5f2fb] cursor-pointer"
            >
              Enter with 2026 sky replay
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
