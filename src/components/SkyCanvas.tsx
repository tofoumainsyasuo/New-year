import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { ChapterId, StarEntry } from '../types';
import { useCapsuleConfig } from '../context/CapsuleConfigContext';
import {
  GOLD_RGB,
  ROSE_RGB,
  computeFieldStars,
  computeStars,
  generateChapterIntroTargets,
  generateConstellation2027,
  getMoonPhaseInfo,
  seededRandom,
  type ChapterIntroTargets,
  type ComputedStar,
  type Constellation2027Result,
  type FieldStar,
} from '../utils/skyMath';
import { soundEngine } from '../utils/soundEngine';

export interface SkyCanvasHandle {
  triggerBurst: (x: number, y: number, color?: string, count?: number) => void;
  triggerParabolicSpark: (
    fromX: number,
    fromY: number,
    color?: string,
    onArrive?: (destX: number, destY: number) => void
  ) => void;
  triggerCelebrationWave: (fromX: number, fromY: number, color?: string) => void;
  triggerLiveShootingStar: (color: string, startXPct?: number, startYPct?: number) => void;
  startReplay: () => void;
  exportSnapshot: () => void;
  enableOrientationParallax: () => void;
  setPortalTension: (charge: number, anchorX?: number, anchorY?: number) => void;
  setFormation: (mode: 'cosmos' | '2027') => void;
  setTimeMachineDate: (ts: number | null) => void;
  setSpotlightStar: (starId: string | null) => void;
  triggerChapterTransit: (to: ChapterId) => void;
}

interface SkyCanvasProps {
  entries: StarEntry[];
  activeChapter: ChapterId;
  onReplayStateChange?: (replaying: boolean) => void;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  start: number;
  duration: number;
}

interface ParabolicSpark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  start: number;
  duration: number;
  color: string;
  arcHeight: number;
  onArrive?: (x: number, y: number) => void;
  arrived?: boolean;
}

interface RippleRing {
  x: number;
  y: number;
  color: string;
  start: number;
  duration: number;
  maxRadius?: number;
}

interface ConstellationEdge {
  a: number;
  b: number;
  alpha: number;
}

interface StarTooltipState {
  visible: boolean;
  x: number;
  y: number;
  header: string;
  milestone: string;
  note: string;
}

const CHAPTER_CAMERA_OFFSET: Record<ChapterId, { x: number; y: number }> = {
  hub: { x: 0, y: 0 },
  wrapped: { x: -0.18, y: -0.1 },
  highlights: { x: 0.16, y: -0.06 },
  bucketlist: { x: -0.12, y: 0.14 },
  letter: { x: 0.2, y: 0.12 },
};

function getMoonGeometry(w: number, h: number) {
  const isMobile = w < 640;
  const mx = w * (isMobile ? 0.14 : 0.82);
  const my = h * (isMobile ? 0.082 : 0.185);
  const mr = isMobile
    ? Math.max(20, Math.min(26, w * 0.062))
    : Math.max(28, Math.min(46, Math.min(w, h) * 0.055));
  return { mx, my, mr };
}

/** Build organic proximity-limited constellation edges so stars form genuine clusters instead of cross-screen lines */
function computeConstellationEdges(stars: ComputedStar[], maxDist: number): ConstellationEdge[] {
  const edges: ConstellationEdge[] = [];
  if (stars.length < 2) return edges;

  // Consider a sliding temporal window and connect close neighbors gracefully
  const windowSize = 10;
  const usedPairs = new Set<string>();
  const degree = new Int8Array(stars.length);

  for (let i = 0; i < stars.length; i++) {
    if (degree[i] >= 2) continue;
    let bestJ = -1;
    let bestD = maxDist;
    const end = Math.min(stars.length - 1, i + windowSize);
    for (let j = i + 1; j <= end; j++) {
      if (degree[j] >= 2) continue;
      const d = Math.hypot(stars[i].x - stars[j].x, stars[i].y - stars[j].y);
      if (d < bestD && d > 22) {
        bestD = d;
        bestJ = j;
      }
    }
    if (bestJ !== -1) {
      const key = `${i}-${bestJ}`;
      if (!usedPairs.has(key)) {
        usedPairs.add(key);
        degree[i]++;
        degree[bestJ]++;
        const strength = 1 - bestD / maxDist;
        edges.push({ a: i, b: bestJ, alpha: 0.06 + strength * 0.12 });
      }
    }
  }
  return edges;
}

function drawFlare(
  targetCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  alpha: number,
  colorRgb: string
) {
  const armLen = size * 3.6;
  targetCtx.save();
  targetCtx.globalAlpha = alpha;
  const dirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  dirs.forEach(([dx, dy]) => {
    const grad = targetCtx.createLinearGradient(cx, cy, cx + dx * armLen, cy + dy * armLen);
    grad.addColorStop(0, colorRgb);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    targetCtx.strokeStyle = grad;
    targetCtx.lineWidth = Math.max(1, size * 0.36);
    targetCtx.beginPath();
    targetCtx.moveTo(cx, cy);
    targetCtx.lineTo(cx + dx * armLen, cy + dy * armLen);
    targetCtx.stroke();
  });
  // Subtle diagonal micro-glint
  const diagLen = size * 1.45;
  [
    [0.707, 0.707],
    [-0.707, -0.707],
    [0.707, -0.707],
    [-0.707, 0.707],
  ].forEach(([dx, dy]) => {
    const grad = targetCtx.createLinearGradient(cx, cy, cx + dx * diagLen, cy + dy * diagLen);
    grad.addColorStop(0, 'rgba(245,242,251,0.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    targetCtx.strokeStyle = grad;
    targetCtx.lineWidth = 0.8;
    targetCtx.beginPath();
    targetCtx.moveTo(cx, cy);
    targetCtx.lineTo(cx + dx * diagLen, cy + dy * diagLen);
    targetCtx.stroke();
  });
  targetCtx.restore();
}

function drawAstronomicalMoon(
  targetCtx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  r: number,
  moonPhase: number
) {
  const illum = (1 - Math.cos(moonPhase * 2 * Math.PI)) / 2;

  // Subtle atmospheric lunar halo
  const outerGlow = targetCtx.createRadialGradient(mx, my, r * 0.75, mx, my, r * 2.9);
  outerGlow.addColorStop(0, `rgba(245,242,251,${(0.08 + 0.16 * illum).toFixed(2)})`);
  outerGlow.addColorStop(0.45, `rgba(210,202,240,${(0.03 + 0.05 * illum).toFixed(2)})`);
  outerGlow.addColorStop(1, 'rgba(245,242,251,0)');
  targetCtx.fillStyle = outerGlow;
  targetCtx.beginPath();
  targetCtx.arc(mx, my, r * 2.9, 0, Math.PI * 2);
  targetCtx.fill();

  // Matte-lunar disc with refined spherical limb shading
  const discGrad = targetCtx.createRadialGradient(mx - r * 0.28, my - r * 0.28, r * 0.12, mx, my, r);
  discGrad.addColorStop(0, '#f3effa');
  discGrad.addColorStop(0.74, '#dfd8ef');
  discGrad.addColorStop(1, '#b8aed0');
  targetCtx.fillStyle = discGrad;
  targetCtx.beginPath();
  targetCtx.arc(mx, my, r, 0, Math.PI * 2);
  targetCtx.fill();

  // Delicate lunar maria clipped inside disc
  targetCtx.save();
  targetCtx.beginPath();
  targetCtx.arc(mx, my, r, 0, Math.PI * 2);
  targetCtx.clip();

  targetCtx.fillStyle = 'rgba(116, 108, 152, 0.15)';
  [
    [-0.32, -0.18, 0.28],
    [0.14, -0.3, 0.22],
    [-0.12, 0.26, 0.3],
    [0.34, 0.18, 0.18],
  ].forEach(([ox, oy, cr]) => {
    targetCtx.beginPath();
    targetCtx.arc(mx + ox * r, my + oy * r, cr * r, 0, Math.PI * 2);
    targetCtx.fill();
  });

  // Shadow limb for real astronomical phase
  const mag = r * (1 - Math.cos(moonPhase * 2 * Math.PI));
  const side = moonPhase < 0.5 ? -1 : 1;
  const shadowGrad = targetCtx.createRadialGradient(
    mx + side * mag,
    my,
    r * 0.2,
    mx + side * mag,
    my,
    r * 1.04
  );
  shadowGrad.addColorStop(0, 'rgba(9, 7, 22, 0.96)');
  shadowGrad.addColorStop(0.88, 'rgba(13, 10, 30, 0.93)');
  shadowGrad.addColorStop(1, 'rgba(13, 10, 30, 0.45)');
  targetCtx.fillStyle = shadowGrad;
  targetCtx.beginPath();
  targetCtx.arc(mx + side * mag, my, r, 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.restore();

  // Hairline lunar rim
  targetCtx.strokeStyle = 'rgba(245, 242, 251, 0.14)';
  targetCtx.lineWidth = 0.7;
  targetCtx.beginPath();
  targetCtx.arc(mx, my, r, 0, Math.PI * 2);
  targetCtx.stroke();
}

export const SkyCanvas = React.forwardRef<SkyCanvasHandle, SkyCanvasProps>(
  ({ entries, activeChapter, onReplayStateChange }, ref) => {
    const { config, nameFor } = useCapsuleConfig();
    const nameForRef = useRef(nameFor);
    nameForRef.current = nameFor;
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const entriesRef = useRef<StarEntry[]>(entries);
    const chapterRef = useRef<ChapterId>(activeChapter);
    const starsRef = useRef<ComputedStar[]>([]);
    const edgesRef = useRef<ConstellationEdge[]>([]);
    const fieldStarsRef = useRef<FieldStar[]>([]);
    const dimsRef = useRef({ w: 0, h: 0 });
    const smoothRef = useRef({ x: 0, y: 0 });
    const targetRef = useRef({ x: 0, y: 0 });
    const burstsRef = useRef<BurstParticle[]>([]);
    const sparksRef = useRef<ParabolicSpark[]>([]);
    const ripplesRef = useRef<RippleRing[]>([]);
    const shootingRef = useRef({
      active: false,
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
      start: 0,
      duration: 900,
      color: '#f0c169',
      live: false,
    });
    const orientationRequestedRef = useRef(false);
    const orientationBaselineRef = useRef<{ beta: number; gamma: number } | null>(null);
    const moonInfoRef = useRef(getMoonPhaseInfo(new Date()));

    // Advanced choreography refs: 2027 constellation morph, fluid circular gravity, time-machine & spotlight lock-on
    const constellation2027Ref = useRef<Constellation2027Result>({
      points: [],
      edges: [],
      trussEdges: [],
      haloEdges: [],
      digitPaths: [],
      bounds: {
        cx: 0,
        cy: 0,
        width: 0,
        height: 0,
        startX: 0,
        startY: 0,
        digitW: 0,
        gap: 0,
        digitCenters: [],
      },
    });
    const formationTargetRef = useRef<number>(0); // 0 = cosmos, 1 = '2027'
    const formationProgressRef = useRef<number>(0);
    const portalTensionRef = useRef<number>(0);
    const portalAnchorRef = useRef<{ x: number; y: number } | null>(null);
    const timeMachineTsRef = useRef<number | null>(null);
    const spotlightStarIdRef = useRef<string | null>(null);
    const spotlightMixRef = useRef<number>(0);
    const lastSpotlightRippleIdRef = useRef<string | null>(null);
    const transitRef = useRef<{
      active: boolean;
      to: ChapterId;
      startMs: number;
      durationMs: number;
      dirX: number;
      dirY: number;
      swirl: number;
      zoom: number;
      introTargets: ChapterIntroTargets | null;
    }>({
      active: false,
      to: 'hub',
      startMs: 0,
      durationMs: 1160,
      dirX: 0,
      dirY: 0,
      swirl: 0,
      zoom: 0,
      introTargets: null,
    });
    const pointerScreenRef = useRef<{ x: number; y: number; active: boolean }>({
      x: 0,
      y: 0,
      active: false,
    });

    const replayRef = useRef({
      active: false,
      startMs: 0,
      durationMs: 7400,
      lastSoundIdx: -1,
      lastSpecialRippleIdx: -1,
      shimmerStartMs: 0,
    });
    const [replayHud, setReplayHud] = useState<{
      active: boolean;
      dateLabel: string;
      count: number;
      countA: number;
      countB: number;
      total: number;
      progress: number;
    }>({
      active: false,
      dateLabel: 'Jan 2026',
      count: 0,
      countA: 0,
      countB: 0,
      total: 0,
      progress: 0,
    });

    const [tooltip, setTooltip] = useState<StarTooltipState>({
      visible: false,
      x: 0,
      y: 0,
      header: '',
      milestone: '',
      note: '',
    });
    const tipTimerRef = useRef<number | null>(null);

    entriesRef.current = entries;
    chapterRef.current = activeChapter;

    useEffect(() => {
      const { w, h } = dimsRef.current;
      if (w > 0 && h > 0) {
        const computed = computeStars(entries, w, h);
        starsRef.current = computed;
        edgesRef.current = computeConstellationEdges(computed, Math.min(185, Math.max(115, w * 0.15)));
        constellation2027Ref.current = generateConstellation2027(computed.length, w, h);
      }
    }, [entries]);

    const addBurst = (x: number, y: number, color = '#f0c169', count = 14) => {
      const now = performance.now();
      const fineCount = Math.min(18, count);
      for (let i = 0; i < fineCount; i++) {
        const angle = (Math.PI * 2 * i) / fineCount + (Math.random() - 0.5) * 0.35;
        const speed = 0.85 + Math.random() * 2.6;
        burstsRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - Math.random() * 0.5,
          r: 0.8 + Math.random() * 1.3,
          color: i % 3 === 0 ? '#f5f2fb' : color,
          start: now,
          duration: 620 + Math.random() * 420,
        });
      }
    };

    const addParabolicSpark = (
      fromX: number,
      fromY: number,
      color = '#f0c169',
      onArrive?: (destX: number, destY: number) => void
    ) => {
      const { w, h } = dimsRef.current;
      const destX = w * (0.3 + Math.random() * 0.4);
      const destY = h * (0.17 + Math.random() * 0.22);
      sparksRef.current.push({
        x1: fromX,
        y1: fromY,
        x2: destX,
        y2: destY,
        start: performance.now(),
        duration: 880,
        color,
        arcHeight: 84,
        onArrive,
        arrived: false,
      });
    };

    // Refined single precision meteor launch + clean ripple (no noisy fireworks)
    const triggerCelebrationWave = (fromX: number, fromY: number, primaryColor = '#f0c169') => {
      addBurst(fromX, fromY, primaryColor, 12);
      addParabolicSpark(fromX, fromY, primaryColor);
    };

    const enableOrientationParallax = () => {
      if (orientationRequestedRef.current) return;
      orientationRequestedRef.current = true;
      const handler = (e: DeviceOrientationEvent) => {
        if (e.beta === null || e.gamma === null) return;
        if (!orientationBaselineRef.current) {
          orientationBaselineRef.current = { beta: e.beta, gamma: e.gamma };
          return;
        }
        const clamp = (v: number) => Math.max(-0.5, Math.min(0.5, v));
        targetRef.current.x = clamp((e.gamma - orientationBaselineRef.current.gamma) / 45);
        targetRef.current.y = clamp((e.beta - orientationBaselineRef.current.beta) / 45);
      };

      const DOE = window.DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof DOE !== 'undefined' && typeof DOE.requestPermission === 'function') {
        DOE.requestPermission()
          .then((res) => {
            if (res === 'granted') window.addEventListener('deviceorientation', handler);
          })
          .catch(() => {});
      } else if (window.DeviceOrientationEvent) {
        window.addEventListener('deviceorientation', handler);
      }
    };

    const startReplay = () => {
      const total = starsRef.current.length;
      if (total === 0) return;
      replayRef.current = {
        active: true,
        startMs: performance.now(),
        durationMs: Math.min(8600, Math.max(4800, total * 72)),
        lastSoundIdx: -1,
        lastSpecialRippleIdx: -1,
        shimmerStartMs: 0,
      };
      setReplayHud({
        active: true,
        dateLabel: 'Jan 2026',
        count: 0,
        countA: 0,
        countB: 0,
        total,
        progress: 0,
      });
      onReplayStateChange?.(true);
    };

    const stopReplay = () => {
      replayRef.current.active = false;
      setReplayHud((prev) => ({ ...prev, active: false }));
      onReplayStateChange?.(false);
    };

    const exportSnapshot = () => {
      const { w: W, h: H } = dimsRef.current;
      if (!W || !H) return;
      const scale = 2;
      const ec = document.createElement('canvas');
      ec.width = W * scale;
      ec.height = H * scale;
      const ex = ec.getContext('2d');
      if (!ex) return;
      ex.scale(scale, scale);

      const bgGrad = ex.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#100c26');
      bgGrad.addColorStop(0.72, '#05040d');
      bgGrad.addColorStop(1, '#05040d');
      ex.fillStyle = bgGrad;
      ex.fillRect(0, 0, W, H);

      const total = entriesRef.current.length;
      const aCount = entriesRef.current.filter((e) => e.who === 'A').length;
      const shareA = total ? aCount / total : 0.5;
      const shareB = total ? (total - aCount) / total : 0.5;

      const blob = (cx: number, cy: number, radius: number, rgb: [number, number, number], opacity: number) => {
        const g = ex.createRadialGradient(cx, cy, 0, cx, cy, radius);
        g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${opacity})`);
        g.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
        ex.fillStyle = g;
        ex.beginPath();
        ex.arc(cx, cy, radius, 0, Math.PI * 2);
        ex.fill();
      };
      blob(W * 0.92, H * -0.05, Math.max(W, H) * 0.6, GOLD_RGB, 0.1 + 0.24 * shareA);
      blob(W * 0.02, H * 1.05, Math.max(W, H) * 0.6, ROSE_RGB, 0.1 + 0.24 * shareB);

      const { mx, my, mr } = getMoonGeometry(W, H);
      drawAstronomicalMoon(ex, mx, my, mr, moonInfoRef.current.phase);

      fieldStarsRef.current.forEach((s) => {
        ex.globalAlpha = s.peakAlpha * 0.75;
        ex.fillStyle = '#f5f2fb';
        ex.beginPath();
        ex.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ex.fill();
      });
      ex.globalAlpha = 1;

      const curStars = starsRef.current;
      ex.strokeStyle = 'rgba(245,242,251,0.08)';
      ex.lineWidth = 0.65;
      ex.beginPath();
      edgesRef.current.forEach((edge) => {
        const sa = curStars[edge.a];
        const sb = curStars[edge.b];
        if (!sa || !sb) return;
        ex.moveTo(sa.x, sa.y);
        ex.lineTo(sb.x, sb.y);
      });
      ex.stroke();

      curStars.forEach((s) => {
        const rr = s.r * 0.82;
        ex.fillStyle = s.color;
        ex.globalAlpha = s.peakAlpha * 0.18;
        ex.beginPath();
        ex.arc(s.x, s.y, rr * 2.1, 0, Math.PI * 2);
        ex.fill();

        ex.globalAlpha = s.peakAlpha;
        ex.beginPath();
        ex.arc(s.x, s.y, rr, 0, Math.PI * 2);
        ex.fill();
        ex.globalAlpha = 1;
        if (s.isSpecial) {
          drawFlare(ex, s.x, s.y, rr, 0.78, s.color);
        }
      });

      ex.fillStyle = 'rgba(245,242,251,0.42)';
      ex.font = '11px "JetBrains Mono", monospace';
      ex.textAlign = 'center';
      ex.fillText(
        `OUR SKY · 2026 (${total} STARS · ${moonInfoRef.current.name.toUpperCase()})`,
        W / 2,
        H - 28
      );

      ec.toBlob((blobObj) => {
        if (!blobObj) return;
        const url = URL.createObjectURL(blobObj);
        const link = document.createElement('a');
        link.href = url;
        link.download = `our-sky-2026-${new Date().toISOString().slice(0, 10)}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      });
    };

    const setPortalTension = (charge: number, anchorX?: number, anchorY?: number) => {
      const clamped = Math.max(0, Math.min(1, charge));
      portalTensionRef.current = clamped;
      if (clamped > 0 && anchorX !== undefined && anchorY !== undefined) {
        portalAnchorRef.current = { x: anchorX, y: anchorY };
      } else if (clamped <= 0) {
        portalAnchorRef.current = null;
      }
    };

    const setFormation = (mode: 'cosmos' | '2027') => {
      formationTargetRef.current = mode === '2027' ? 1 : 0;
    };

    const setTimeMachineDate = (ts: number | null) => {
      timeMachineTsRef.current = ts;
    };

    const setSpotlightStar = (starId: string | null) => {
      spotlightStarIdRef.current = starId;
      if (starId === null) {
        lastSpotlightRippleIdRef.current = null;
      }
    };

    const triggerChapterTransit = (to: ChapterId) => {
      const profiles: Record<ChapterId, { dirX: number; dirY: number; swirl: number; zoom: number }> = {
        wrapped: { dirX: 0, dirY: 0, swirl: 0.22, zoom: 0.14 },
        highlights: { dirX: -0.95, dirY: 0, swirl: 0, zoom: 0.04 },
        bucketlist: { dirX: 0, dirY: 0.84, swirl: -0.04, zoom: 0.05 },
        letter: { dirX: 0.72, dirY: -0.46, swirl: 0.08, zoom: 0.07 },
        hub: { dirX: 0, dirY: 0, swirl: -0.14, zoom: -0.1 },
      };
      const p = profiles[to] || profiles.hub;
      const { w, h } = dimsRef.current;
      const introTargets =
        w > 0 && h > 0 && starsRef.current.length > 0
          ? generateChapterIntroTargets(to, starsRef.current.length, w, h)
          : null;
      transitRef.current = {
        active: true,
        to,
        startMs: performance.now(),
        durationMs: 1160,
        dirX: p.dirX,
        dirY: p.dirY,
        swirl: p.swirl,
        zoom: p.zoom,
        introTargets,
      };
    };

    const triggerLiveShootingStar = (color: string, startXPct = 0.16, startYPct = 0.14) => {
      const { w, h } = dimsRef.current;
      const W = w || window.innerWidth;
      const H = h || window.innerHeight;
      const x1 = W * Math.max(0.08, Math.min(0.55, startXPct));
      const y1 = H * Math.max(0.08, Math.min(0.36, startYPct));
      const x2 = Math.min(W * 0.92, x1 + W * 0.36);
      const y2 = Math.min(H * 0.62, y1 + H * 0.2);
      shootingRef.current = {
        active: true,
        x1,
        y1,
        x2,
        y2,
        start: performance.now(),
        duration: 1080,
        color,
        live: true,
      };
      addBurst(x1, y1, color, 10);
      window.setTimeout(() => {
        addBurst(x2, y2, color, 18);
        ripplesRef.current.push({
          x: x2,
          y: y2,
          color,
          start: performance.now(),
          duration: 1100,
          maxRadius: 96,
        });
      }, 920);
    };

    useImperativeHandle(ref, () => ({
      triggerBurst: addBurst,
      triggerParabolicSpark: addParabolicSpark,
      triggerCelebrationWave,
      triggerLiveShootingStar,
      startReplay,
      exportSnapshot,
      enableOrientationParallax,
      setPortalTension,
      setFormation,
      setTimeMachineDate,
      setSpotlightStar,
      triggerChapterTransit,
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const resize = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        dimsRef.current = { w, h };
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const computed = computeStars(entriesRef.current, w, h);
        starsRef.current = computed;
        edgesRef.current = computeConstellationEdges(computed, Math.min(185, Math.max(115, w * 0.15)));
        constellation2027Ref.current = generateConstellation2027(computed.length, w, h);
        fieldStarsRef.current = computeFieldStars(w, h);
      };

      resize();

      const onMouseMove = (e: MouseEvent) => {
        targetRef.current.x = e.clientX / window.innerWidth - 0.5;
        targetRef.current.y = e.clientY / window.innerHeight - 0.5;
        pointerScreenRef.current = { x: e.clientX, y: e.clientY, active: true };
      };

      const onMouseLeave = () => {
        pointerScreenRef.current.active = false;
      };

      const showSkyTooltip = (x: number, y: number, header: string, milestone: string, note: string) => {
        setTooltip({
          visible: true,
          x: Math.max(125, Math.min(window.innerWidth - 125, x)),
          y: Math.max(85, y),
          header,
          milestone,
          note,
        });
        if (tipTimerRef.current) window.clearTimeout(tipTimerRef.current);
        tipTimerRef.current = window.setTimeout(() => {
          setTooltip((prev) => ({ ...prev, visible: false }));
        }, 4200);
      };

      const handleSkyHit = (clientX: number, clientY: number) => {
        const { w, h } = dimsRef.current;
        const sx = smoothRef.current.x;
        const sy = smoothRef.current.y;

        // Interactive Moon tap
        const { mx, my, mr } = getMoonGeometry(w, h);
        const moonScreenX = mx + sx * 8;
        const moonScreenY = my + sy * 8;
        if (Math.hypot(moonScreenX - clientX, moonScreenY - clientY) <= mr + 14) {
          const info = moonInfoRef.current;
          ripplesRef.current.push({
            x: moonScreenX,
            y: moonScreenY,
            color: '#f5f2fb',
            start: performance.now(),
            duration: 950,
            maxRadius: mr * 1.9,
          });
          soundEngine.playChime();
          showSkyTooltip(
            moonScreenX,
            moonScreenY + mr * 0.4,
            `Tonight's Moon · ${info.illuminationPct}% lit`,
            info.name,
            'Same moon above both of you tonight.'
          );
          return;
        }

        // Individual 2026 stars
        const curStars = starsRef.current;
        let hit: ComputedStar | null = null;
        let bestD = 22;

        for (const s of curStars) {
          const px = s.x + sx * s.parallax;
          const py = s.y + sy * s.parallax;
          const d = Math.hypot(px - clientX, py - clientY);
          if (d < bestD) {
            bestD = d;
            hit = s;
          }
        }

        if (hit) {
          const px = hit.x + sx * hit.parallax;
          const py = hit.y + sy * hit.parallax;
          const dateObj = new Date(hit.time);
          const dateStr = dateObj.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
          const timeStr = dateObj.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
          const milestoneParts = [hit.milestoneLabel, hit.countLabel].filter(Boolean).join(' · ');

          ripplesRef.current.push({
            x: px,
            y: py,
            color: hit.who === 'A' ? '#f0c169' : '#dd8291',
            start: performance.now(),
            duration: 850,
          });
          soundEngine.playChime();
          showSkyTooltip(
            px,
            py,
            `${nameForRef.current(hit.who)} · ${dateStr} · ${timeStr}`,
            milestoneParts,
            hit.note
          );
        } else {
          setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        }
      };

      const onGlobalClick = (e: MouseEvent) => {
        const el = e.target as HTMLElement | null;
        if (!el) return;
        if (
          el.closest(
            'button, a, input, textarea, select, [role="button"], [role="dialog"], .interactive-surface'
          )
        ) {
          return;
        }
        handleSkyHit(e.clientX, e.clientY);
      };

      let shootTimer: number | null = null;
      const scheduleShoot = () => {
        const delay = 14000 + Math.random() * 20000;
        shootTimer = window.setTimeout(() => {
          if (!document.hidden && !reduceMotion) {
            const { w, h } = dimsRef.current;
            const x1 = w * (0.1 + Math.random() * 0.5);
            const y1 = h * (0.06 + Math.random() * 0.22);
            shootingRef.current = {
              active: true,
              x1,
              y1,
              x2: x1 + w * (0.16 + Math.random() * 0.16),
              y2: y1 + h * (0.1 + Math.random() * 0.14),
              start: performance.now(),
              duration: 720 + Math.random() * 300,
              color: '#f0c169',
              live: false,
            };
          }
          scheduleShoot();
        }, delay);
      };
      if (!reduceMotion) scheduleShoot();

      let resizeTimer: number | null = null;
      const onResize = () => {
        if (resizeTimer) window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(resize, 100);
      };

      window.addEventListener('resize', onResize);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseleave', onMouseLeave);
      window.addEventListener('click', onGlobalClick);

      let rafId = 0;
      let lastHudUpdate = 0;
      let lastDrawTime = 0;
      let prevFrameMs = performance.now();
      let lastTmTs: number | null = null;
      let lastFormT = -1;
      let lastSpotId: string | null = null;

      const drawFrame = (now: number) => {
        rafId = requestAnimationFrame(drawFrame);
        if (document.hidden) return;
        const frameDtSec = Math.min(0.08, Math.max(0.008, (now - prevFrameMs) / 1000));
        prevFrameMs = now;

        // Frame-rate independent 2027 formation morph (~0.95s crisp arrival on both 120Hz phones & software renderers)
        const fDiff = formationTargetRef.current - formationProgressRef.current;
        if (reduceMotion) {
          formationProgressRef.current = formationTargetRef.current;
        } else if (Math.abs(fDiff) > 0.002) {
          const step = Math.sign(fDiff) * Math.min(Math.abs(fDiff), frameDtSec * 1.15);
          formationProgressRef.current += step;
        } else {
          formationProgressRef.current = formationTargetRef.current;
        }
        const formT = formationProgressRef.current;
        const isMorphing = Math.abs(formationTargetRef.current - formT) > 0.002 || formT !== lastFormT;

        // Smooth spotlight lock-on transition
        const spotId = spotlightStarIdRef.current;
        const spotTarget = spotId !== null ? 1 : 0;
        if (reduceMotion) {
          spotlightMixRef.current = spotTarget;
        } else {
          spotlightMixRef.current += (spotTarget - spotlightMixRef.current) * 0.12;
          if (Math.abs(spotTarget - spotlightMixRef.current) < 0.003) {
            spotlightMixRef.current = spotTarget;
          }
        }
        const spotMix = spotlightMixRef.current;
        const spotChanged = spotId !== lastSpotId;

        const tension = portalTensionRef.current;
        const tmTs = timeMachineTsRef.current;
        const tmChanged = tmTs !== lastTmTs;

        // Chapter transit star-gathering numeral-to-motif envelope (0 -> 1 over 1160ms)
        const tr = transitRef.current;
        let transitP = 0;
        let transitEnv = 0;
        let transitDeriv = 0;
        if (tr.active) {
          const p = (now - tr.startMs) / tr.durationMs;
          if (p >= 1 || reduceMotion) {
            tr.active = false;
            tr.introTargets = null;
          } else {
            transitP = Math.max(0, Math.min(1, p));
            transitEnv = Math.sin(transitP * Math.PI);
            // Peak starlight comet streak intensity during numeral gather & motif bloom
            transitDeriv = Math.pow(transitEnv, 1.15);
          }
        }

        // Adaptive frame pacing: full 60fps only during active motion; always gentle under reduced-motion
        const hasActiveFx =
          replayRef.current.active ||
          isMorphing ||
          tr.active ||
          tension > 0.01 ||
          tmChanged ||
          spotChanged ||
          spotMix > 0.01 ||
          sparksRef.current.length > 0 ||
          burstsRef.current.length > 0 ||
          ripplesRef.current.length > 0 ||
          shootingRef.current.active;
        const minInterval = reduceMotion ? (tmChanged || isMorphing || spotChanged ? 40 : 240) : 34;
        if ((!hasActiveFx || reduceMotion) && now - lastDrawTime < minInterval) return;
        lastDrawTime = now;
        lastTmTs = tmTs;
        lastFormT = formT;
        lastSpotId = spotId;

        const { w: W, h: H } = dimsRef.current;
        if (!W || !H) return;

        const cam = CHAPTER_CAMERA_OFFSET[chapterRef.current] || { x: 0, y: 0 };
        if (!reduceMotion) {
          smoothRef.current.x += (targetRef.current.x + cam.x - smoothRef.current.x) * 0.045;
          smoothRef.current.y += (targetRef.current.y + cam.y - smoothRef.current.y) * 0.045;
        }

        ctx.clearRect(0, 0, W, H);
        const sx = smoothRef.current.x;
        const sy = smoothRef.current.y;
        const t = now / 1000;

        // 1. Astronomical Moon (cycles real lunar phase dynamically during Time-Machine mode!)
        const activeMoonPhase =
          tmTs !== null ? getMoonPhaseInfo(new Date(tmTs)).phase : moonInfoRef.current.phase;
        const { mx, my, mr } = getMoonGeometry(W, H);
        // On narrow mobile screens, soften the top-left moon slightly while 2027 header is displayed
        const moonAlpha = W < 640 && formT > 0.05 ? Math.max(0.28, 1 - formT * 0.65) : 1;
        ctx.save();
        ctx.globalAlpha = moonAlpha;
        drawAstronomicalMoon(ctx, mx + sx * 8, my + sy * 8, mr, activeMoonPhase);
        ctx.restore();

        // 2. Ambient Background Field Stars (ultra-fine pinpoint field)
        const field = fieldStarsRef.current;
        ctx.fillStyle = '#f5f2fb';
        for (let i = 0; i < field.length; i++) {
          const fs = field[i];
          const twinkle = reduceMotion ? 1 : 0.78 + 0.22 * Math.sin(t * fs.twinkleSpeed * 0.65 + fs.twinklePhase);
          ctx.globalAlpha = fs.peakAlpha * 0.72 * twinkle;
          ctx.beginPath();
          ctx.arc(fs.x + sx * fs.parallax, fs.y + sy * fs.parallax, fs.r * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 3. Chronological 2026 Replay State
        const curStars = starsRef.current;
        const replay = replayRef.current;
        let visibleCount = curStars.length;
        let replayProgress = 1;
        let shimmerBoost = 0;

        if (replay.active && curStars.length > 0) {
          const elapsed = now - replay.startMs;
          replayProgress = Math.min(1, elapsed / replay.durationMs);
          visibleCount = Math.min(curStars.length, Math.floor(replayProgress * curStars.length));

          if (visibleCount > 0 && visibleCount - 1 > replay.lastSoundIdx) {
            const stride = Math.max(1, Math.floor(curStars.length / 26));
            if ((visibleCount - 1) % stride === 0) {
              soundEngine.playPentatonicBell(Math.floor((visibleCount - 1) / stride));
            }
            const newest = curStars[visibleCount - 1];
            if (newest && newest.isSpecial && visibleCount - 1 !== replay.lastSpecialRippleIdx) {
              replay.lastSpecialRippleIdx = visibleCount - 1;
              ripplesRef.current.push({
                x: newest.x + sx * newest.parallax,
                y: newest.y + sy * newest.parallax,
                color: newest.who === 'A' ? '#f0c169' : '#dd8291',
                start: now,
                duration: 900,
              });
            }
            replay.lastSoundIdx = visibleCount - 1;
          }

          if (now - lastHudUpdate > 85 || replayProgress >= 1) {
            lastHudUpdate = now;
            const currentStar = curStars[Math.max(0, Math.min(curStars.length - 1, visibleCount - 1))];
            const label = currentStar
              ? new Date(currentStar.time).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
              : '2026';
            let cA = 0;
            for (let k = 0; k < visibleCount; k++) {
              if (curStars[k].who === 'A') cA++;
            }
            setReplayHud({
              active: true,
              dateLabel: label,
              count: visibleCount,
              countA: cA,
              countB: visibleCount - cA,
              total: curStars.length,
              progress: replayProgress,
            });
          }

          if (replayProgress >= 1) {
            if (!replay.shimmerStartMs) {
              replay.shimmerStartMs = now;
              soundEngine.playFinaleChord();
            }
            const shimmerElapsed = now - replay.shimmerStartMs;
            shimmerBoost = Math.sin(Math.min(1, shimmerElapsed / 1450) * Math.PI) * 0.42;
            if (shimmerElapsed > 1550) {
              stopReplay();
            }
          }
        }

        // Precompute current screen positions for all stars (Cosmos <-> 2027 morph & Organic Circular Gravity)
        const c2027 = constellation2027Ref.current;
        const easedForm = formT * formT * (3 - 2 * formT);
        const anchor = portalAnchorRef.current;
        const gravityX = anchor ? anchor.x : W / 2;
        const gravityY = anchor ? anchor.y : H / 2;
        const gravityRadius = Math.min(W, H) * 0.48;
        const starPosX = new Float32Array(curStars.length);
        const starPosY = new Float32Array(curStars.length);
        const starPrevX = new Float32Array(curStars.length);
        const starPrevY = new Float32Array(curStars.length);
        const starVisible = new Uint8Array(curStars.length);
        const starGravityBoost = new Float32Array(curStars.length);
        const starIntroBoost = new Float32Array(curStars.length);
        let spotlightIdx = -1;
        const midX = W / 2;
        const midY = H / 2;
        const smoothStep = (v: number) => {
          const c = Math.max(0, Math.min(1, v));
          return c * c * (3 - 2 * c);
        };
        const introTargets = tr.active && easedForm < 0.2 ? tr.introTargets : null;

        for (let i = 0; i < curStars.length; i++) {
          const s = curStars[i];
          if (i >= visibleCount) continue;
          const isSpotlit = spotId !== null && s.id === spotId;
          if (tmTs !== null && s.time > tmTs && easedForm < 0.05 && !isSpotlit) continue;
          starVisible[i] = 1;
          if (isSpotlit) spotlightIdx = i;

          let bx = s.x + sx * s.parallax;
          let by = s.y + sy * s.parallax;
          let streakDx = 0;
          let streakDy = 0;

          // Star-gathering numeral -> tailored chapter motif intro choreography
          if (transitEnv > 0.002 && easedForm < 0.2) {
            const it = introTargets?.points[i];
            if (it && it.participates) {
              // Phase 1 (0..0.44): gather into sculpted numeral; Phase 2 (0.44..0.78): morph into chapter motif; Phase 3 (0.78..1): release back to cosmos
              const stagger = it.orderT * 0.08;
              const gatherIn = smoothStep((transitP - stagger) / 0.3);
              const motifMix = smoothStep((transitP - 0.42) / 0.24);
              const releaseOut = smoothStep((transitP - 0.78) / 0.22);
              const holdWeight = gatherIn * (1 - releaseOut);

              // Subtle live rotation on astrolabe ('wrapped') and vinyl ('letter') motifs
              let mxTarget = it.motifX;
              let myTarget = it.motifY;
              if (motifMix > 0.01 && (tr.to === 'wrapped' || tr.to === 'letter')) {
                const rot = (tr.to === 'wrapped' ? 0.34 : 0.42) * motifMix;
                const dmx = mxTarget - midX;
                const dmy = myTarget - midY;
                const cosR = Math.cos(rot);
                const sinR = Math.sin(rot);
                mxTarget = midX + dmx * cosR - dmy * sinR;
                myTarget = midY + dmx * sinR + dmy * cosR;
              }

              const targetX = it.glyphX + (mxTarget - it.glyphX) * motifMix;
              const targetY = it.glyphY + (myTarget - it.glyphY) * motifMix;
              const dxT = targetX - bx;
              const dyT = targetY - by;
              // Graceful curved orbital swoop while gathering & releasing
              const swirlSign = i % 2 === 0 ? 1 : -1;
              const arcAmt = Math.sin(holdWeight * Math.PI) * 0.17 * swirlSign;
              const nx = bx + dxT * holdWeight - dyT * arcAmt;
              const ny = by + dyT * holdWeight + dxT * arcAmt;

              // Velocity-proportional comet trail (strongest during gather-in and motif-bloom)
              const motionVel =
                Math.sin(gatherIn * Math.PI) * 0.32 +
                Math.sin(motifMix * Math.PI) * 0.22 +
                Math.sin(releaseOut * Math.PI) * 0.24;
              streakDx = (nx - bx) * Math.min(0.45, motionVel * 0.95);
              streakDy = (ny - by) * Math.min(0.45, motionVel * 0.95);
              bx = nx;
              by = ny;
              starIntroBoost[i] = holdWeight * (it.isAnchor ? 1 : 0.55);
            } else {
              // Ambient non-gathered cosmos stars perform a restrained telescope slew around the focal numeral
              const depth = 0.45 + (s.parallax / 32) * 0.8;
              const dxC = bx - midX;
              const dyC = by - midY;
              const zScale = 1 + tr.zoom * transitEnv * depth;
              const angle = tr.swirl * transitEnv * depth;
              const cosA = Math.cos(angle);
              const sinA = Math.sin(angle);
              const rx = (dxC * cosA - dyC * sinA) * zScale;
              const ry = (dxC * sinA + dyC * cosA) * zScale;
              const panScale = Math.min(W, H) * 0.08 * depth;
              const nx = midX + rx + tr.dirX * panScale * transitEnv;
              const ny = midY + ry + tr.dirY * panScale * transitEnv;
              streakDx = (nx - bx) * 0.46 * transitDeriv;
              streakDy = (ny - by) * 0.46 * transitDeriv;
              bx = nx;
              by = ny;
            }
          }

          // Organic circular differential gravity well anchored to the hold button (zero rectangular box rotation!)
          if (tension > 0.005) {
            const dx = bx - gravityX;
            const dy = by - gravityY;
            const dist = Math.hypot(dx, dy);
            const rNorm = dist / Math.max(1, gravityRadius);
            // Smooth Gaussian circular falloff: outer corners stay anchored in deep space, inner/mid stars weave a luminous circular crown
            const influence = Math.exp(-rNorm * rNorm * 0.62);
            const easedTension = tension * tension * (3 - 2 * tension);
            const crownR =
              Math.max(76, Math.min(132, gravityRadius * 0.44)) +
              (seededRandom(i * 23 + 11) - 0.5) * 54;
            const pull = easedTension * influence * 0.72;
            const nextDist = dist + (crownR - dist) * pull;
            const orbitVel = (0.35 + seededRandom(i * 17 + 5) * 0.9) / (0.45 + rNorm * 0.9);
            const baseAngle = Math.atan2(dy, dx);
            const nextAngle = baseAngle + easedTension * influence * orbitVel * 0.65;
            bx = gravityX + Math.cos(nextAngle) * nextDist;
            by = gravityY + Math.sin(nextAngle) * nextDist;
            starGravityBoost[i] = influence * easedTension;
          }

          // Choreographed sequential wave morph (2 -> 0 -> 2 -> 7) into the 3-tier star-atlas constellation
          if (easedForm > 0.001 && c2027.points[i]) {
            const tp = c2027.points[i];
            const stagger = tp.role === 'halo' ? 0.05 : tp.digitIndex * 0.085;
            const localT = Math.max(0, Math.min(1, (formT - stagger) / Math.max(0.24, 1 - stagger)));
            const localEased = localT * localT * (3 - 2 * localT);
            const parallaxFactor = tp.role === 'halo' ? 12 : tp.role === 'anchor' ? 5 : 6.5;
            const tx = tp.x + sx * parallaxFactor;
            const ty = tp.y + sy * parallaxFactor;
            const dxM = tx - bx;
            const dyM = ty - by;
            // Gentle perpendicular orbital arc mid-flight (zero at start and exact lock at arrival)
            const arcSign = i % 2 === 0 ? 1 : -1;
            const arcWave = Math.sin(localEased * Math.PI) * (tp.role === 'halo' ? 0.06 : 0.18) * arcSign;
            const nextX = bx + dxM * localEased - dyM * arcWave;
            const nextY = by + dyM * localEased + dxM * arcWave;
            if (isMorphing && tp.role !== 'halo') {
              const morphStreak = Math.sin(localEased * Math.PI) * 0.22;
              streakDx = (nextX - bx) * morphStreak;
              streakDy = (nextY - by) * morphStreak;
            }
            bx = nextX;
            by = nextY;
          }

          // Keep any actively spotlighted star cleanly inside the unobstructed open-sky band (never behind top/bottom HUD)
          if (isSpotlit && spotMix > 0.01 && easedForm < 0.2) {
            const minSafeY = Math.min(H * 0.27, 178);
            const maxSafeY = Math.max(minSafeY + 60, H - (W < 640 ? 378 : 330));
            const minSafeX = W < 640 ? 52 : 88;
            const maxSafeX = W - minSafeX;
            const safeX = Math.max(minSafeX, Math.min(maxSafeX, bx));
            const safeY = Math.max(minSafeY, Math.min(maxSafeY, by));
            bx = bx + (safeX - bx) * spotMix;
            by = by + (safeY - by) * spotMix;
          }

          starPosX[i] = bx;
          starPosY[i] = by;
          starPrevX[i] = bx - streakDx;
          starPrevY[i] = by - streakDy;
        }

        // Fire a clean observatory lock-on ripple once when a new spotlight star activates
        if (spotlightIdx !== -1 && spotId !== null && lastSpotlightRippleIdRef.current !== spotId) {
          lastSpotlightRippleIdRef.current = spotId;
          const spStar = curStars[spotlightIdx];
          ripplesRef.current.push({
            x: starPosX[spotlightIdx],
            y: starPosY[spotlightIdx],
            color: spStar.who === 'A' ? '#f0c169' : '#dd8291',
            start: now,
            duration: 1100,
            maxRadius: 48,
          });
        }

        // 4A. Delicate Observatory Constellation Hairlines (fades out cleanly as 2027 forms or spotlight dims sky)
        const edges = edgesRef.current;
        const spotDim = spotlightIdx !== -1 ? 1 - spotMix * 0.62 : 1;
        const cosmosEdgeAlpha = Math.min(0.28, 0.08 + shimmerBoost * 0.18) * (1 - easedForm) * spotDim;
        if (edges.length > 0 && visibleCount > 1 && cosmosEdgeAlpha > 0.01) {
          ctx.lineWidth = 0.65;
          ctx.strokeStyle = `rgba(245,242,251,${cosmosEdgeAlpha.toFixed(3)})`;
          ctx.beginPath();
          for (let i = 0; i < edges.length; i++) {
            const e = edges[i];
            if (!starVisible[e.a] || !starVisible[e.b]) continue;
            ctx.moveTo(starPosX[e.a], starPosY[e.a]);
            ctx.lineTo(starPosX[e.b], starPosY[e.b]);
          }
          ctx.stroke();
        }

        // 4A-2. Subtle Converging Light Filaments into the Circular Hold Reticle during Portal Charge
        if (tension > 0.04 && easedForm < 0.2) {
          const easedTension = tension * tension * (3 - 2 * tension);
          const nearGravity: Array<{ idx: number; dist: number }> = [];
          for (let i = 0; i < curStars.length; i++) {
            if (!starVisible[i] || starGravityBoost[i] < 0.18) continue;
            const d = Math.hypot(starPosX[i] - gravityX, starPosY[i] - gravityY);
            if (d > 68 && d < gravityRadius * 1.15) {
              nearGravity.push({ idx: i, dist: d });
            }
          }
          nearGravity.sort((a, b) => a.dist - b.dist);
          const rays = nearGravity.slice(0, 16);
          const ringR = 68;
          ctx.lineWidth = 0.7;
          for (let k = 0; k < rays.length; k++) {
            const { idx, dist } = rays[k];
            const sxPos = starPosX[idx];
            const syPos = starPosY[idx];
            const ux = (sxPos - gravityX) / Math.max(1, dist);
            const uy = (syPos - gravityY) / Math.max(1, dist);
            const targetX = gravityX + ux * ringR;
            const targetY = gravityY + uy * ringR;
            const rayOp = easedTension * (1 - dist / (gravityRadius * 1.2)) * 0.32;
            const grad = ctx.createLinearGradient(sxPos, syPos, targetX, targetY);
            const cRgb = curStars[idx].who === 'A' ? '240,193,105' : '221,130,145';
            grad.addColorStop(0, `rgba(${cRgb},${rayOp.toFixed(3)})`);
            grad.addColorStop(1, `rgba(${cRgb},0)`);
            ctx.strokeStyle = grad;
            ctx.beginPath();
            ctx.moveTo(sxPos, syPos);
            ctx.lineTo(targetX, targetY);
            ctx.stroke();
          }
        }

        // 4A-3. Star-Gathering Numeral & Chapter-Motif Constellation Filaments during Chapter Intro
        if (introTargets && transitEnv > 0.05) {
          const isRosePrimary = tr.to === 'highlights' || tr.to === 'letter';
          const primaryRgb = isRosePrimary ? '221,130,145' : '240,193,105';
          const secondaryRgb = isRosePrimary ? '240,193,105' : '221,130,145';

          // Soft ambient halo cradling the gathered star-numeral
          const introGlow = ctx.createRadialGradient(midX, midY, 8, midX, midY, Math.min(W, H) * 0.34);
          introGlow.addColorStop(0, `rgba(${primaryRgb},${(0.11 * transitEnv).toFixed(3)})`);
          introGlow.addColorStop(0.55, `rgba(${secondaryRgb},${(0.045 * transitEnv).toFixed(3)})`);
          introGlow.addColorStop(1, `rgba(${primaryRgb},0)`);
          ctx.fillStyle = introGlow;
          ctx.beginPath();
          ctx.arc(midX, midY, Math.min(W, H) * 0.34, 0, Math.PI * 2);
          ctx.fill();

          // Phase 1 sculpted numeral smooth Bezier trace (peaks around p = 0.24..0.46 as real stars gather onto it)
          const glyphLineAlpha =
            smoothStep((transitP - 0.14) / 0.16) * (1 - smoothStep((transitP - 0.44) / 0.14));
          if (glyphLineAlpha > 0.02) {
            if (introTargets.glyphPath && introTargets.glyphPath.pts.length > 2) {
              const pts = introTargets.glyphPath.pts;
              ctx.beginPath();
              ctx.moveTo(pts[0][0], pts[0][1]);
              for (let k = 1; k < pts.length; k++) {
                ctx.lineTo(pts[k][0], pts[k][1]);
              }
              if (introTargets.glyphPath.closed) ctx.closePath();
              ctx.lineWidth = 5;
              ctx.strokeStyle = `rgba(${primaryRgb},${(0.18 * glyphLineAlpha).toFixed(3)})`;
              ctx.stroke();
              ctx.lineWidth = 1.45;
              ctx.strokeStyle = `rgba(245,242,251,${(0.72 * glyphLineAlpha).toFixed(3)})`;
              ctx.stroke();
            } else if (introTargets.glyphEdges.length > 0) {
              ctx.lineWidth = 3.2;
              ctx.strokeStyle = `rgba(${primaryRgb},${(0.16 * glyphLineAlpha).toFixed(3)})`;
              ctx.beginPath();
              for (let i = 0; i < introTargets.glyphEdges.length; i++) {
                const [a, bIdx] = introTargets.glyphEdges[i];
                if (!starVisible[a] || !starVisible[bIdx]) continue;
                ctx.moveTo(starPosX[a], starPosY[a]);
                ctx.lineTo(starPosX[bIdx], starPosY[bIdx]);
              }
              ctx.stroke();
              ctx.lineWidth = 1.15;
              ctx.strokeStyle = `rgba(245,242,251,${(0.62 * glyphLineAlpha).toFixed(3)})`;
              ctx.stroke();
            }
          }

          // Phase 2 chapter-motif constellation filaments (peaks around p = 0.54..0.78)
          const motifLineAlpha =
            smoothStep((transitP - 0.46) / 0.16) * (1 - smoothStep((transitP - 0.76) / 0.16));
          if (motifLineAlpha > 0.02 && introTargets.motifEdges.length > 0) {
            ctx.lineWidth = 2.6;
            ctx.strokeStyle = `rgba(${secondaryRgb},${(0.14 * motifLineAlpha).toFixed(3)})`;
            ctx.beginPath();
            for (let i = 0; i < introTargets.motifEdges.length; i++) {
              const [a, bIdx] = introTargets.motifEdges[i];
              if (!starVisible[a] || !starVisible[bIdx]) continue;
              ctx.moveTo(starPosX[a], starPosY[a]);
              ctx.lineTo(starPosX[bIdx], starPosY[bIdx]);
            }
            ctx.stroke();

            ctx.lineWidth = 1.05;
            ctx.strokeStyle = `rgba(${primaryRgb},${(0.55 * motifLineAlpha).toFixed(3)})`;
            ctx.stroke();
          }
        }

        // 4B. Astronomical Star-Atlas Plate & Multi-Tier '2 0 2 7' Constellation Geometry
        if (easedForm > 0.12 && c2027.bounds.width > 0) {
          const atlasAlpha = Math.max(0, (easedForm - 0.12) / 0.88);
          const b = c2027.bounds;
          const acx = b.cx + sx * 4;
          const acy = b.cy + sy * 4;
          const isMobileView = W < 640;

          // Subtle dual-tone cosmic luminescence cradling the sculpted numerals
          const leftGlow = ctx.createRadialGradient(
            b.startX + b.width * 0.28 + sx * 4,
            acy,
            8,
            b.startX + b.width * 0.28 + sx * 4,
            acy,
            b.width * 0.44
          );
          leftGlow.addColorStop(0, `rgba(240,193,105,${(0.085 * atlasAlpha).toFixed(3)})`);
          leftGlow.addColorStop(1, 'rgba(240,193,105,0)');
          ctx.fillStyle = leftGlow;
          ctx.beginPath();
          ctx.arc(b.startX + b.width * 0.28 + sx * 4, acy, b.width * 0.44, 0, Math.PI * 2);
          ctx.fill();

          const rightGlow = ctx.createRadialGradient(
            b.startX + b.width * 0.72 + sx * 4,
            acy,
            8,
            b.startX + b.width * 0.72 + sx * 4,
            acy,
            b.width * 0.44
          );
          rightGlow.addColorStop(0, `rgba(221,130,145,${(0.08 * atlasAlpha).toFixed(3)})`);
          rightGlow.addColorStop(1, 'rgba(221,130,145,0)');
          ctx.fillStyle = rightGlow;
          ctx.beginPath();
          ctx.arc(b.startX + b.width * 0.72 + sx * 4, acy, b.width * 0.44, 0, Math.PI * 2);
          ctx.fill();

          // Precision celestial astrolabe coordinate plate behind '2 0 2 7'
          const eclipticR = isMobileView
            ? Math.min(W * 0.45, b.height * 1.12)
            : Math.min(W * 0.34, H * 0.34);
          ctx.save();
          ctx.translate(acx, acy);

          // Outer calibrated ecliptic circle with 72 hairline degree ticks
          ctx.save();
          ctx.rotate(reduceMotion ? 0 : t * 0.016);
          ctx.strokeStyle = `rgba(245,242,251,${(0.095 * atlasAlpha).toFixed(3)})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.arc(0, 0, eclipticR, 0, Math.PI * 2);
          ctx.stroke();

          for (let deg = 0; deg < 360; deg += 5) {
            const rad = (deg * Math.PI) / 180;
            const isCard = deg % 90 === 0;
            const isMajor = deg % 30 === 0;
            const innerR = eclipticR - (isCard ? 10 : isMajor ? 6 : 3);
            ctx.strokeStyle = isCard
              ? `rgba(240,193,105,${(0.36 * atlasAlpha).toFixed(3)})`
              : `rgba(245,242,251,${((isMajor ? 0.2 : 0.1) * atlasAlpha).toFixed(3)})`;
            ctx.lineWidth = isCard ? 1.05 : 0.65;
            ctx.beginPath();
            ctx.moveTo(Math.cos(rad) * innerR, Math.sin(rad) * innerR);
            ctx.lineTo(Math.cos(rad) * eclipticR, Math.sin(rad) * eclipticR);
            ctx.stroke();
          }
          ctx.restore();

          // Inner dashed celestial meridian ellipse framing the four numerals
          ctx.strokeStyle = `rgba(221,130,145,${(0.14 * atlasAlpha).toFixed(3)})`;
          ctx.lineWidth = 0.7;
          ctx.setLineDash([3, 7]);
          ctx.beginPath();
          ctx.ellipse(0, 0, b.width * 0.56, b.height * 0.74, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Whisper-fine architectural capline & baseline celestial rules
          const ruleHalfW = b.width * 0.55;
          const capY = -b.height * 0.54;
          const baseY = b.height * 0.56;
          const ruleGrad = ctx.createLinearGradient(-ruleHalfW, 0, ruleHalfW, 0);
          ruleGrad.addColorStop(0, 'rgba(245,242,251,0)');
          ruleGrad.addColorStop(0.2, `rgba(240,193,105,${(0.14 * atlasAlpha).toFixed(3)})`);
          ruleGrad.addColorStop(0.5, `rgba(245,242,251,${(0.12 * atlasAlpha).toFixed(3)})`);
          ruleGrad.addColorStop(0.8, `rgba(221,130,145,${(0.14 * atlasAlpha).toFixed(3)})`);
          ruleGrad.addColorStop(1, 'rgba(245,242,251,0)');
          ctx.strokeStyle = ruleGrad;
          ctx.lineWidth = 0.65;
          ctx.beginPath();
          ctx.moveTo(-ruleHalfW, capY);
          ctx.lineTo(ruleHalfW, capY);
          ctx.moveTo(-ruleHalfW, baseY);
          ctx.lineTo(ruleHalfW, baseY);
          ctx.stroke();

          // Tiny vertical plumb ticks + bespoke chapter filigree halos + engraved atlas labels for each digit (2 · 0 · 2 · 7)
          for (let d = 0; d < b.digitCenters.length; d++) {
            const dc = b.digitCenters[d];
            const dx = dc.x - b.cx;
            const dy = dc.y - b.cy;
            const isRoseDigit = d === 1 || d === 3;
            const digitRgb = isRoseDigit ? '221,130,145' : '240,193,105';

            // Baseline plumb tick
            ctx.strokeStyle = `rgba(${digitRgb},${(0.38 * atlasAlpha).toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(dx, baseY - 3);
            ctx.lineTo(dx, baseY + 5);
            ctx.stroke();

            // Subtle per-digit astronomical chapter motif etched behind each numeral
            ctx.save();
            ctx.translate(dx, dy);
            const mr = b.digitW * (isMobileView ? 0.56 : 0.62);
            if (d === 0) {
              // First '2' (Wrapped / Observatory): delicate orbital compass halo & cardinal ticks
              ctx.strokeStyle = `rgba(240,193,105,${(0.16 * atlasAlpha).toFixed(3)})`;
              ctx.lineWidth = 0.7;
              ctx.beginPath();
              ctx.arc(0, 0, mr, 0, Math.PI * 2);
              ctx.stroke();
              const sweepA = reduceMotion ? -0.6 : -0.6 + t * 0.25;
              ctx.strokeStyle = `rgba(240,193,105,${(0.24 * atlasAlpha).toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(Math.cos(sweepA) * mr, Math.sin(sweepA) * mr);
              ctx.stroke();
            } else if (d === 1) {
              // '0' (Highlights / Darkroom): 35mm viewfinder corner brackets
              const bw = b.digitW * 0.58;
              const bh = b.height * 0.56;
              const corner = isMobileView ? 6 : 9;
              ctx.strokeStyle = `rgba(221,130,145,${(0.24 * atlasAlpha).toFixed(3)})`;
              ctx.lineWidth = 0.85;
              ctx.beginPath();
              // TL
              ctx.moveTo(-bw, -bh + corner);
              ctx.lineTo(-bw, -bh);
              ctx.lineTo(-bw + corner, -bh);
              // TR
              ctx.moveTo(bw - corner, -bh);
              ctx.lineTo(bw, -bh);
              ctx.lineTo(bw, -bh + corner);
              // BL
              ctx.moveTo(-bw, bh - corner);
              ctx.lineTo(-bw, bh);
              ctx.lineTo(-bw + corner, bh);
              // BR
              ctx.moveTo(bw - corner, bh);
              ctx.lineTo(bw, bh);
              ctx.lineTo(bw, bh - corner);
              ctx.stroke();
            } else if (d === 2) {
              // Second '2' (Bucket List / Garden): delicate botanical horizon dome arc + apex bud dot
              ctx.strokeStyle = `rgba(240,193,105,${(0.2 * atlasAlpha).toFixed(3)})`;
              ctx.lineWidth = 0.75;
              ctx.beginPath();
              ctx.arc(0, b.height * 0.48, b.digitW * 0.62, Math.PI * 1.12, Math.PI * 1.88);
              ctx.stroke();
              ctx.fillStyle = `rgba(240,193,105,${(0.45 * atlasAlpha).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(0, -b.height * 0.14, 1.6, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // '7' (Song & Letter / Vinyl): subtle partial concentric vinyl groove arcs
              ctx.strokeStyle = `rgba(221,130,145,${(0.18 * atlasAlpha).toFixed(3)})`;
              ctx.lineWidth = 0.7;
              for (const mult of [0.56, 0.74]) {
                ctx.beginPath();
                ctx.arc(0, 0, mr * mult, -Math.PI * 0.18, Math.PI * 0.68);
                ctx.stroke();
              }
            }
            ctx.restore();

            // Crisp engraved atlas caption under baseline plumb tick
            if (atlasAlpha > 0.35) {
              const capAlpha = ((atlasAlpha - 0.35) / 0.65) * 0.52;
              ctx.save();
              ctx.font = isMobileView
                ? '500 8px "JetBrains Mono", monospace'
                : '500 9px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.fillStyle = `rgba(245,242,251,${capAlpha.toFixed(3)})`;
              const shortLabels = ['II', '0', 'II', 'VII'];
              ctx.fillText(isMobileView ? shortLabels[d] : dc.label, dx, baseY + 17);
              ctx.restore();
            }
          }
          ctx.restore();

          // Tier 3 Ambient Halo Constellation Webs (keeps the outer sky alive)
          if (c2027.haloEdges.length > 0) {
            ctx.lineWidth = 0.55;
            ctx.strokeStyle = `rgba(245,242,251,${(0.095 * atlasAlpha).toFixed(3)})`;
            ctx.beginPath();
            for (let i = 0; i < c2027.haloEdges.length; i++) {
              const [a, bIdx] = c2027.haloEdges[i];
              if (!starVisible[a] || !starVisible[bIdx]) continue;
              ctx.moveTo(starPosX[a], starPosY[a]);
              ctx.lineTo(starPosX[bIdx], starPosY[bIdx]);
            }
            ctx.stroke();
          }

          // Smooth Calligraphic Star-Atlas Curves for '2 0 2 7' (silk-smooth Bezier splines + dual starlight waves)
          if (c2027.digitPaths.length > 0) {
            const pulseHead = reduceMotion ? -1 : ((t * 0.26) % 1.45) - 0.2;
            const pulseHead2 = reduceMotion ? -1 : 1.2 - ((t * 0.18) % 1.45);
            const pathOffX = sx * 5;
            const pathOffY = sy * 5;

            for (let d = 0; d < c2027.digitPaths.length; d++) {
              const dp = c2027.digitPaths[d];
              if (dp.pts.length < 2) continue;
              // Fade each digit's luminous curve in sequentially as its stars arrive
              const digitStagger = d * 0.085;
              const digitArrived = smoothStep((formT - digitStagger - 0.18) / 0.56);
              const digitAlpha = atlasAlpha * digitArrived;
              if (digitAlpha <= 0.01) continue;

              const isRoseDigit = d === 1 || d === 3;
              const primaryRgb = isRoseDigit ? '221,130,145' : '240,193,105';
              const accentRgb = isRoseDigit ? '240,193,105' : '221,130,145';

              // 1. Soft atmospheric calligraphy ribbon aura behind the curve
              ctx.save();
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              ctx.beginPath();
              ctx.moveTo(dp.pts[0][0] + pathOffX, dp.pts[0][1] + pathOffY);
              for (let k = 1; k < dp.pts.length; k++) {
                ctx.lineTo(dp.pts[k][0] + pathOffX, dp.pts[k][1] + pathOffY);
              }
              if (dp.closed) ctx.closePath();

              ctx.strokeStyle = `rgba(${primaryRgb},${(0.14 * digitAlpha).toFixed(3)})`;
              ctx.lineWidth = isMobileView ? 5.2 : 7.2;
              ctx.stroke();

              // 2. Crisp star-atlas calligraphic curve
              const grad = ctx.createLinearGradient(
                dp.pts[0][0] + pathOffX,
                b.startY + pathOffY,
                dp.pts[dp.pts.length - 1][0] + pathOffX,
                b.startY + b.height + pathOffY
              );
              grad.addColorStop(0, `rgba(${primaryRgb},${(0.68 * digitAlpha).toFixed(3)})`);
              grad.addColorStop(0.55, `rgba(245,242,251,${(0.52 * digitAlpha).toFixed(3)})`);
              grad.addColorStop(1, `rgba(${accentRgb},${(0.62 * digitAlpha).toFixed(3)})`);
              ctx.strokeStyle = grad;
              ctx.lineWidth = isMobileView ? 1.15 : 1.45;
              ctx.stroke();

              // 3. Traveling starlight pulse highlight gliding smoothly along each Bezier segment
              for (let k = 0; k < dp.pts.length - 1; k++) {
                const segU = (d + k / (dp.pts.length - 1)) / 4;
                const dist1 = Math.abs(segU - pulseHead);
                const dist2 = Math.abs(segU - pulseHead2);
                const p1 = pulseHead >= 0 && dist1 < 0.11 ? (1 - dist1 / 0.11) : 0;
                const p2 = pulseHead2 >= 0 && dist2 < 0.09 ? (1 - dist2 / 0.09) * 0.55 : 0;
                const boost = Math.min(1, p1 + p2);
                if (boost > 0.04) {
                  ctx.strokeStyle = `rgba(245,242,251,${(boost * 0.82 * digitAlpha).toFixed(3)})`;
                  ctx.lineWidth = (isMobileView ? 1.5 : 2.0) + boost * 1.1;
                  ctx.beginPath();
                  ctx.moveTo(dp.pts[k][0] + pathOffX, dp.pts[k][1] + pathOffY);
                  ctx.lineTo(dp.pts[k + 1][0] + pathOffX, dp.pts[k + 1][1] + pathOffY);
                  ctx.stroke();
                }
              }
              ctx.restore();
            }
          }
        }

        // 4C. Subtle Magnetic Pointer Filaments & Star Reticle (only in open cosmos mode)
        const ptr = pointerScreenRef.current;
        if (ptr.active && easedForm < 0.25 && spotMix < 0.2 && !reduceMotion) {
          const nearIndices: number[] = [];
          let closestIdx = -1;
          let closestDist = 42;
          for (let i = 0; i < curStars.length; i++) {
            if (!starVisible[i]) continue;
            const d = Math.hypot(starPosX[i] - ptr.x, starPosY[i] - ptr.y);
            if (d < 125) {
              nearIndices.push(i);
              if (d < closestDist) {
                closestDist = d;
                closestIdx = i;
              }
            }
          }
          if (nearIndices.length > 0) {
            ctx.lineWidth = 0.6;
            for (let k = 0; k < Math.min(nearIndices.length, 8); k++) {
              const idx = nearIndices[k];
              const d = Math.hypot(starPosX[idx] - ptr.x, starPosY[idx] - ptr.y);
              const op = (1 - d / 125) * 0.22 * (1 - easedForm);
              ctx.strokeStyle =
                curStars[idx].who === 'A'
                  ? `rgba(240,193,105,${op.toFixed(3)})`
                  : `rgba(221,130,145,${op.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(ptr.x, ptr.y);
              ctx.lineTo(starPosX[idx], starPosY[idx]);
              ctx.stroke();
            }
          }
          if (closestIdx !== -1) {
            const rx = starPosX[closestIdx];
            const ry = starPosY[closestIdx];
            ctx.strokeStyle = 'rgba(240,193,105,0.45)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.arc(rx, ry, 9, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // 5. Real 2026 Stars (pinpoint astronomical optics — crisp cores, refined halos)
        for (let i = 0; i < curStars.length; i++) {
          if (!starVisible[i]) continue;
          const s = curStars[i];
          const isThisSpotlit = i === spotlightIdx;
          let bloom = 1;
          if (replay.active) {
            const starStart = replay.startMs + (i / Math.max(1, curStars.length)) * replay.durationMs;
            const age = (now - starStart) / 520;
            const clampedAge = Math.max(0, Math.min(1, age));
            bloom = 1 - Math.pow(1 - clampedAge, 3);
            if (bloom <= 0) continue;
          }

          // Highlight freshly-ignited stars within trailing 48h window during Time-Machine scrub
          let tmFresh = 0;
          if (tmTs !== null && easedForm < 0.2) {
            const ageHours = (tmTs - s.time) / 3600000;
            if (ageHours >= 0 && ageHours < 48) {
              tmFresh = 1 - ageHours / 48;
            }
          }

          const c2027Pt = easedForm > 0.01 ? c2027.points[i] : undefined;
          const isAnchor2027 = c2027Pt?.role === 'anchor';
          const isRibbon2027 = c2027Pt?.role === 'ribbon';
          const isHalo2027 = c2027Pt?.role === 'halo';
          const isMobileView = W < 640;

          const twinkle = reduceMotion ? 0 : s.twinkleAmp * 0.55 * Math.sin(t * s.twinkleSpeed * 0.65 + s.twinklePhase);
          const gravBoost = starGravityBoost[i];
          const introBoost = starIntroBoost[i];
          const formAlphaShift = isAnchor2027
            ? easedForm * 0.42
            : isRibbon2027
            ? easedForm * 0.18
            : isHalo2027
            ? -easedForm * 0.18
            : easedForm * 0.2;
          const rawAlpha =
            Math.max(
              0.12,
              Math.min(
                0.98,
                s.peakAlpha +
                  twinkle +
                  shimmerBoost * 0.3 +
                  formAlphaShift +
                  tmFresh * 0.35 +
                  gravBoost * 0.32 +
                  introBoost * 0.36
              )
            ) * bloom;
          const alpha = isThisSpotlit ? Math.min(1, rawAlpha + spotMix * 0.5) : rawAlpha * spotDim;

          // 3-tier pinpoint starlight sizing when formed into 2027 (prevents muddy bead-blurs!)
          const cosmosR =
            s.r * (0.8 + tmFresh * 0.55 + gravBoost * 0.25 + introBoost * 0.36) +
            (isThisSpotlit ? spotMix * 1.15 : 0);
          const target2027R = isAnchor2027
            ? (isMobileView ? 1.85 : 2.35) + (c2027Pt?.bayerLabel ? 0.55 : 0)
            : isRibbon2027
            ? (isMobileView ? 0.72 : 0.92) + seededRandom(i * 19 + 3) * (isMobileView ? 0.58 : 0.72)
            : (isMobileView ? 0.75 : 0.95) + seededRandom(i * 23 + 7) * 0.65;
          const baseRadius =
            easedForm > 0.005 ? cosmosR + (target2027R - cosmosR) * easedForm : cosmosR;
          const rr =
            Math.max(0.65, baseRadius) *
            (replay.active && bloom < 0.95 ? 1 + (1 - bloom) * 0.9 : 1) *
            bloom;
          const px = starPosX[i];
          const py = starPosY[i];

          // Luminous starlight comet trails during star-gathering chapter intro OR 2027 constellation wave morph
          if (transitDeriv > 0.04 || isMorphing) {
            const vx = px - starPrevX[i];
            const vy = py - starPrevY[i];
            if (vx * vx + vy * vy > 2.2) {
              const sGrad = ctx.createLinearGradient(starPrevX[i], starPrevY[i], px, py);
              const cRgb = s.who === 'A' ? '240,193,105' : '221,130,145';
              const trailStrength = introBoost > 0.1 ? 0.85 : transitDeriv > 0.04 ? 0.68 * transitDeriv : 0.58;
              sGrad.addColorStop(0, `rgba(${cRgb},0)`);
              sGrad.addColorStop(1, `rgba(${cRgb},${(alpha * trailStrength).toFixed(3)})`);
              ctx.strokeStyle = sGrad;
              ctx.lineWidth = Math.max(0.85, rr * (introBoost > 0.1 ? 0.95 : 0.82));
              ctx.beginPath();
              ctx.moveTo(starPrevX[i], starPrevY[i]);
              ctx.lineTo(px, py);
              ctx.stroke();
            }
          }

          ctx.fillStyle = s.color;
          // Tight, delicate optical halo (ultra-tight on ribbon stardust so digits stay razor-crisp)
          const haloOpacityMult =
            isRibbon2027 && easedForm > 0.25
              ? 0.09 + (1 - easedForm) * 0.08
              : isAnchor2027 && easedForm > 0.25
              ? 0.24
              : 0.16 + shimmerBoost * 0.2 + tmFresh * 0.25 + introBoost * 0.14;
          const haloRadiusMult =
            isRibbon2027 && easedForm > 0.25
              ? 1.75
              : isAnchor2027 && easedForm > 0.25
              ? 2.85
              : 2.15 + shimmerBoost * 0.9 + tmFresh * 1.4 + introBoost * 0.55;
          ctx.globalAlpha = alpha * haloOpacityMult;
          ctx.beginPath();
          ctx.arc(px, py, rr * haloRadiusMult, 0, Math.PI * 2);
          ctx.fill();

          // Crisp star core (bright moonlight center on 2027 primary anchor stars & gathered intro anchors)
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(px, py, rr, 0, Math.PI * 2);
          ctx.fill();
          if ((isAnchor2027 && easedForm > 0.35) || introBoost > 0.65) {
            ctx.fillStyle = '#f5f2fb';
            ctx.globalAlpha = alpha * (isAnchor2027 ? easedForm * 0.88 : introBoost * 0.82);
            ctx.beginPath();
            ctx.arc(px, py, Math.max(0.75, rr * 0.52), 0, Math.PI * 2);
            ctx.fill();
          }

          // Four-point astronomical diffraction spikes on milestone stars, 2027 anchors & gathered numeral anchors
          const showAnchorFlare = isAnchor2027 && easedForm > 0.4;
          const showIntroFlare = introBoost > 0.72;
          if ((s.isSpecial || tmFresh > 0.55 || isThisSpotlit || showAnchorFlare || showIntroFlare) && bloom > 0.35) {
            ctx.globalAlpha = 1;
            if (showAnchorFlare && !isThisSpotlit) {
              const anchorFlareScale = c2027Pt?.bayerLabel ? 1.55 : 1.05;
              const fSize = rr * anchorFlareScale;
              const fAlpha = Math.min(0.92, ((easedForm - 0.4) / 0.6) * (c2027Pt?.bayerLabel ? 0.9 : 0.62));
              drawFlare(ctx, px, py, fSize, fAlpha, s.color);
            } else if (showIntroFlare && !isThisSpotlit) {
              drawFlare(ctx, px, py, rr * 1.15, Math.min(0.85, introBoost * 0.85), s.color);
            } else if (!isRibbon2027 || easedForm < 0.35 || isThisSpotlit) {
              const flareSize = isThisSpotlit ? rr * (1.4 + spotMix * 0.85) : rr * 1.05;
              const flareAlpha = isThisSpotlit
                ? Math.min(1, 0.82 + spotMix * 0.18)
                : bloom * (0.76 + shimmerBoost * 0.16) * spotDim;
              drawFlare(ctx, px, py, flareSize, flareAlpha, s.color);
            }
          }

          // Whisper-fine Greek Bayer star-atlas designation on the 4 prime anchors (α, β, γ, δ)
          if (c2027Pt?.bayerLabel && easedForm > 0.55) {
            const labelAlpha = ((easedForm - 0.55) / 0.45) * 0.54;
            ctx.save();
            ctx.font = '500 10px "JetBrains Mono", monospace';
            ctx.fillStyle = `rgba(245,242,251,${labelAlpha.toFixed(3)})`;
            const lx = Math.min(W - 18, px + (isMobileView ? 6 : 9));
            ctx.fillText(c2027Pt.bayerLabel, lx, py - 9);
            ctx.restore();
          }
        }
        ctx.globalAlpha = 1;

        // 5B. Observatory Spotlight Target Reticle around the actively featured star
        if (spotlightIdx !== -1 && spotMix > 0.04) {
          const spStar = curStars[spotlightIdx];
          const spx = starPosX[spotlightIdx];
          const spy = starPosY[spotlightIdx];
          const rgbStr = spStar.who === 'A' ? '240,193,105' : '221,130,145';

          // Ethereal soft radial spotlight bloom (no flat coin edge)
          const bloomR = 44 * spotMix;
          const bloomGrad = ctx.createRadialGradient(spx, spy, 1, spx, spy, Math.max(4, bloomR));
          bloomGrad.addColorStop(0, `rgba(${rgbStr},${(0.28 * spotMix).toFixed(3)})`);
          bloomGrad.addColorStop(0.45, `rgba(${rgbStr},${(0.08 * spotMix).toFixed(3)})`);
          bloomGrad.addColorStop(1, `rgba(${rgbStr},0)`);
          ctx.fillStyle = bloomGrad;
          ctx.beginPath();
          ctx.arc(spx, spy, Math.max(4, bloomR), 0, Math.PI * 2);
          ctx.fill();

          // Precision counter-rotating observatory calibration ring + cardinal ticks
          const ringR = 22 + (1 - spotMix) * 14;
          ctx.save();
          ctx.translate(spx, spy);
          ctx.rotate(reduceMotion ? 0 : t * 0.35);
          ctx.strokeStyle = `rgba(${rgbStr},${(0.72 * spotMix).toFixed(3)})`;
          ctx.lineWidth = 1.05;
          ctx.setLineDash([4, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          // Cardinal precision ticks
          ctx.strokeStyle = `rgba(245,242,251,${(0.78 * spotMix).toFixed(3)})`;
          ctx.lineWidth = 1;
          const innerT = ringR + 4;
          const outerT = ringR + 10;
          ctx.beginPath();
          ctx.moveTo(spx, spy - innerT);
          ctx.lineTo(spx, spy - outerT);
          ctx.moveTo(spx, spy + innerT);
          ctx.lineTo(spx, spy + outerT);
          ctx.moveTo(spx - innerT, spy);
          ctx.lineTo(spx - outerT, spy);
          ctx.moveTo(spx + innerT, spy);
          ctx.lineTo(spx + outerT, spy);
          ctx.stroke();

          // Gentle rhythmic pulse wave radiating from the spotlighted star
          if (!reduceMotion) {
            const pulse = (t * 0.65) % 1;
            ctx.strokeStyle = `rgba(${rgbStr},${((1 - pulse) * 0.42 * spotMix).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(spx, spy, ringR + pulse * 26, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // 6. Shooting Star
        const sh = shootingRef.current;
        if (sh.active) {
          const p = (now - sh.start) / sh.duration;
          if (p >= 1) {
            sh.active = false;
          } else {
            const headX = sh.x1 + (sh.x2 - sh.x1) * p;
            const headY = sh.y1 + (sh.y2 - sh.y1) * p;
            const tailLen = sh.live ? 0.28 : 0.16;
            const tailP = Math.max(0, p - tailLen);
            const tailX = sh.x1 + (sh.x2 - sh.x1) * tailP;
            const tailY = sh.y1 + (sh.y2 - sh.y1) * tailP;
            const rgbTail = sh.color === '#dd8291' ? '221,130,145' : '240,193,105';
            const grad = ctx.createLinearGradient(tailX, tailY, headX, headY);
            grad.addColorStop(0, 'rgba(245,242,251,0)');
            grad.addColorStop(0.55, `rgba(${rgbTail},${sh.live ? '0.68' : '0.38'})`);
            grad.addColorStop(1, 'rgba(255,252,244,0.96)');
            ctx.strokeStyle = grad;
            ctx.lineWidth = sh.live ? 2.4 : 1.5;
            if (sh.live) {
              ctx.save();
              const headBloom = ctx.createRadialGradient(headX, headY, 0, headX, headY, 16);
              headBloom.addColorStop(0, 'rgba(255,252,244,0.95)');
              headBloom.addColorStop(0.35, `rgba(${rgbTail},0.55)`);
              headBloom.addColorStop(1, `rgba(${rgbTail},0)`);
              ctx.fillStyle = headBloom;
              ctx.beginPath();
              ctx.arc(headX, headY, 16, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
            ctx.lineWidth = sh.live ? 2.4 : 1.3;
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(headX, headY);
            ctx.stroke();

            ctx.fillStyle = 'rgba(245,242,251,0.94)';
            ctx.beginPath();
            ctx.arc(headX, headY, 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 7. Precision Meteor Launch Spark
        if (sparksRef.current.length > 0) {
          sparksRef.current = sparksRef.current.filter((sp) => {
            const p = (now - sp.start) / sp.duration;
            if (p >= 1) {
              if (!sp.arrived) {
                sp.arrived = true;
                addBurst(sp.x2, sp.y2, sp.color, 18);
                ripplesRef.current.push({
                  x: sp.x2,
                  y: sp.y2,
                  color: sp.color,
                  start: now,
                  duration: 1050,
                  maxRadius: 38,
                });
                sp.onArrive?.(sp.x2, sp.y2);
              }
              return false;
            }
            const eased = 1 - Math.pow(1 - p, 2);
            const x = sp.x1 + (sp.x2 - sp.x1) * eased;
            const arcLift = Math.sin(p * Math.PI) * sp.arcHeight;
            const y = sp.y1 + (sp.y2 - sp.y1) * eased - arcLift;

            const prevP = Math.max(0, p - 0.12);
            const prevEased = 1 - Math.pow(1 - prevP, 2);
            const tx = sp.x1 + (sp.x2 - sp.x1) * prevEased;
            const ty = sp.y1 + (sp.y2 - sp.y1) * prevEased - Math.sin(prevP * Math.PI) * sp.arcHeight;

            const grad = ctx.createLinearGradient(tx, ty, x, y);
            grad.addColorStop(0, 'rgba(245,242,251,0)');
            grad.addColorStop(1, sp.color);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(x, y);
            ctx.stroke();

            ctx.fillStyle = '#f5f2fb';
            ctx.beginPath();
            ctx.arc(x, y, 2.2, 0, Math.PI * 2);
            ctx.fill();
            return true;
          });
        }

        // 8. Fine Dust Particles
        if (burstsRef.current.length > 0) {
          burstsRef.current = burstsRef.current.filter((pt) => {
            const p = (now - pt.start) / pt.duration;
            if (p >= 1) return false;
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.vx *= 0.955;
            pt.vy *= 0.955;
            const alpha = Math.max(0, (1 - p) * 0.85);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.r * (1 - p * 0.45), 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
            return true;
          });
        }

        // 10. Star & Moon Tap Ripple Rings
        if (ripplesRef.current.length > 0) {
          ripplesRef.current = ripplesRef.current.filter((rp) => {
            const p = (now - rp.start) / rp.duration;
            if (p >= 1) return false;
            const eased = 1 - Math.pow(1 - p, 3);
            const maxR = rp.maxRadius || 34;
            ctx.save();
            ctx.globalAlpha = (1 - p) * 0.72;
            ctx.strokeStyle = rp.color;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, 6 + eased * maxR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            return true;
          });
        }
      };

      rafId = requestAnimationFrame(drawFrame);

      return () => {
        cancelAnimationFrame(rafId);
        if (shootTimer) window.clearTimeout(shootTimer);
        if (resizeTimer) window.clearTimeout(resizeTimer);
        if (tipTimerRef.current) window.clearTimeout(tipTimerRef.current);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseleave', onMouseLeave);
        window.removeEventListener('click', onGlobalClick);
      };
    }, []);

    return (
      <>
        <canvas
          ref={canvasRef}
          id="sky"
          data-testid="sky-canvas"
          className="sky-canvas"
          aria-hidden="true"
        />

        {/* Floating Star / Moon Tooltip */}
        <div
          role="status"
          aria-live="polite"
          className={`fixed z-30 pointer-events-none max-w-[260px] rounded-xl px-3.5 py-2.5 text-center transition-all duration-200 glass-menu ${
            tooltip.visible
              ? 'opacity-100 -translate-x-1/2 -translate-y-[130%]'
              : 'opacity-0 -translate-x-1/2 -translate-y-[115%]'
          }`}
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <div className="font-mono-meta text-[11px] tracking-wide text-[#f5f2fb]">
            {tooltip.header}
          </div>
          {tooltip.milestone && (
            <div className="mt-1 font-mono-meta text-[11px] text-[#f0c169]">
              &#10022; {tooltip.milestone}
            </div>
          )}
          {tooltip.note && (
            <div className="mt-1 font-serif-display italic text-xs text-[#f5f2fb]/85">
              &ldquo;{tooltip.note}&rdquo;
            </div>
          )}
        </div>

        {/* Chronological 2026 Time-Lapse Replay HUD */}
        {replayHud.active && (
          <div
            data-testid="replay-hud"
            className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 w-[min(92vw,390px)] rounded-2xl px-4 py-3.5 glass-menu animate-stage-enter"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono-meta text-[10px] uppercase tracking-[0.2em] text-[#f0c169]">
                  replaying 2026 sky
                </div>
                <div className="mt-0.5 flex items-baseline gap-2.5">
                  <span className="font-serif-display italic text-base text-[#f5f2fb]">
                    {replayHud.dateLabel}
                  </span>
                  <span className="font-mono-meta text-[11px] text-[#f5f2fb]/55 tabular-nums">
                    {replayHud.count} / {replayHud.total}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={stopReplay}
                className="min-h-[36px] shrink-0 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-mono-meta text-[11px] uppercase tracking-wider text-[#f5f2fb]/80 hover:bg-white/10 hover:text-[#f5f2fb] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>

            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#f0c169] to-[#dd8291] transition-all duration-100"
                style={{ width: `${Math.round(replayHud.progress * 100)}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between font-mono-meta text-[10px] tracking-wide text-[#f5f2fb]/55 tabular-nums">
              <span className="text-[#f0c169]">
                {config.couple.nameA} · {replayHud.countA}
              </span>
              <span className="text-[#dd8291]">
                {config.couple.nameB} · {replayHud.countB}
              </span>
            </div>
          </div>
        )}
      </>
    );
  }
);

SkyCanvas.displayName = 'SkyCanvas';
