import type { ChapterId, CheerEntry, HabitItem, Identity, ReasonEntry, StarEntry } from '../types';

export const GOLD_RGB: [number, number, number] = [240, 193, 105];
export const ROSE_RGB: [number, number, number] = [221, 130, 145];
export const MOONLIGHT_RGB: [number, number, number] = [245, 242, 251];

const MONTH_LONG = [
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
];

/** Exact deterministic PRNG from OurSky sky.html so star placement matches */
export function seededRandom(seed: number): number {
  const x = Math.sin(seed * 999.7) * 10000;
  return x - Math.floor(x);
}

/** Exact astronomical synodic moon phase calculation from OurSky sky.html */
export function getMoonPhase(date: Date): number {
  const synodicMonth = 29.530588853;
  const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14, 0);
  const diffDays = (date.getTime() - knownNewMoon) / 86400000;
  let phase = (diffDays % synodicMonth) / synodicMonth;
  if (phase < 0) phase += 1;
  return phase;
}

export function lerpColor(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): string {
  const clamped = Math.max(0, Math.min(1, t));
  return (
    'rgb(' +
    Math.round(a[0] + (b[0] - a[0]) * clamped) +
    ',' +
    Math.round(a[1] + (b[1] - a[1]) * clamped) +
    ',' +
    Math.round(a[2] + (b[2] - a[2]) * clamped) +
    ')'
  );
}

export interface ComputedStar {
  id: string;
  index: number;
  x: number;
  y: number;
  who: Identity;
  time: number;
  note: string;
  milestoneLabel: string;
  countLabel: string;
  isSpecial: boolean;
  r: number;
  peakAlpha: number;
  twinkleAmp: number;
  twinklePhase: number;
  twinkleSpeed: number;
  parallax: number;
  color: string;
}

export function computeStars(entries: StarEntry[], width: number, height: number): ComputedStar[] {
  const pad = 26;
  const usableW = Math.max(1, width - pad * 2);
  const usableH = Math.max(1, height - pad * 2);

  return entries.map((e, i) => {
    const isSpecial = Boolean(e.milestoneLabel || e.countLabel);
    const sizeF = seededRandom(i * 2 + 10);
    const brightF = seededRandom(i * 2 + 11);
    let r = 0.8 + sizeF * sizeF * 3.4;
    let peakAlpha = 0.35 + brightF * 0.65;
    let twinkleAmp = (1 - brightF) * 0.32;
    if (isSpecial) {
      r = 4.6;
      peakAlpha = 1;
      twinkleAmp = 0;
    }
    const twinklePhase = seededRandom(i * 2 + 12) * Math.PI * 2;
    const twinkleSpeed = 0.3 + seededRandom(i * 2 + 13) * 0.5;
    const parallax = 5 + sizeF * 17;
    const whoRGB = e.who === 'A' ? GOLD_RGB : ROSE_RGB;
    const color = isSpecial
      ? lerpColor(MOONLIGHT_RGB, whoRGB, 1)
      : lerpColor(MOONLIGHT_RGB, whoRGB, 0.25 + brightF * 0.75);

    return {
      id: e.id,
      index: i,
      x: pad + seededRandom(i * 2 + 1) * usableW,
      y: pad + seededRandom(i * 2 + 2) * usableH,
      who: e.who,
      time: e.time,
      note: e.note || '',
      milestoneLabel: e.milestoneLabel || '',
      countLabel: e.countLabel || '',
      isSpecial,
      r,
      peakAlpha,
      twinkleAmp,
      twinklePhase,
      twinkleSpeed,
      parallax,
      color,
    };
  });
}

export interface FieldStar {
  x: number;
  y: number;
  r: number;
  peakAlpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  parallax: number;
}

export function computeFieldStars(width: number, height: number): FieldStar[] {
  const area = Math.max(1, width * height);
  const target = Math.max(40, Math.min(260, Math.round(area / 8500)));
  const moonR = Math.max(24, Math.min(46, Math.min(width, height) * 0.055));
  const moonX = width * 0.8;
  const moonY = height * 0.2;
  const exclude = moonR * 1.6;
  const arr: FieldStar[] = [];

  for (let i = 0; i < target * 1.25 && arr.length < target; i++) {
    const fx = seededRandom(i * 3 + 5001) * width;
    const fy = seededRandom(i * 3 + 5002) * height;
    if (Math.hypot(fx - moonX, fy - moonY) < exclude) continue;
    const sizeF = seededRandom(i * 3 + 5003);
    arr.push({
      x: fx,
      y: fy,
      r: 0.35 + sizeF * sizeF * 0.9,
      peakAlpha: 0.07 + sizeF * 0.2,
      twinklePhase: seededRandom(i * 3 + 5004) * Math.PI * 2,
      twinkleSpeed: 0.12 + seededRandom(i * 3 + 5005) * 0.22,
      parallax: 1.5 + sizeF * 4.5,
    });
  }
  return arr;
}

export function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12:00 AM';
  if (h < 12) return `${h}:00 AM`;
  if (h === 12) return '12:00 PM';
  return `${h - 12}:00 PM`;
}

export function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function computeLongestStreak(entries: StarEntry[]): number {
  if (entries.length === 0) return 0;
  const uniqueDays = Array.from(new Set(entries.map((e) => startOfLocalDay(e.time)))).sort(
    (a, b) => a - b
  );
  if (uniqueDays.length === 0) return 0;
  const oneDay = 86400000;
  let best = 1;
  let current = 1;
  for (let i = 1; i < uniqueDays.length; i++) {
    // Allow 23h-25h gap to tolerate DST transitions cleanly
    const diff = uniqueDays[i] - uniqueDays[i - 1];
    if (diff >= oneDay - 7200000 && diff <= oneDay + 7200000) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

export function computeHabitBestStreak(
  checkinMap: Record<string, boolean | number> | undefined,
  target?: number
): number {
  if (!checkinMap) return 0;
  const doneTimes = Object.entries(checkinMap)
    .filter(([, val]) => (target ? (Number(val) || 0) >= target : Boolean(val)))
    .map(([key]) => {
      const parts = key.split('-').map(Number);
      if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
      return new Date(parts[0], parts[1] - 1, parts[2]).getTime();
    })
    .filter((t): t is number => t !== null)
    .sort((a, b) => a - b);

  if (doneTimes.length === 0) return 0;
  const oneDay = 86400000;
  let best = 1;
  let current = 1;
  for (let i = 1; i < doneTimes.length; i++) {
    const diff = doneTimes[i] - doneTimes[i - 1];
    if (diff >= oneDay - 7200000 && diff <= oneDay + 7200000) {
      current += 1;
      if (current > best) best = current;
    } else if (diff > 0) {
      current = 1;
    }
  }
  return best;
}

export function getStageFromStreak(streak: number): 0 | 1 | 2 | 3 | 4 {
  if (streak <= 0) return 0;
  if (streak <= 2) return 1;
  if (streak <= 6) return 2;
  if (streak <= 13) return 3;
  return 4;
}

/** Maps bucket list completion progress (done / total) to OurSky plant stage 0-4 */
export function getPlantStageFromProgress(done: number, total: number): 0 | 1 | 2 | 3 | 4 {
  if (total <= 0 || done <= 0) return 0;
  const ratio = done / total;
  if (ratio >= 1) return 4;
  if (ratio >= 0.7) return 3;
  if (ratio >= 0.35) return 2;
  return 1;
}

export interface MoonPhaseInfo {
  phase: number;
  illuminationPct: number;
  name: string;
}

export function getMoonPhaseInfo(date: Date): MoonPhaseInfo {
  const phase = getMoonPhase(date);
  const illuminationPct = Math.round(((1 - Math.cos(phase * 2 * Math.PI)) / 2) * 100);
  let name = 'New Moon';
  if (phase < 0.03 || phase >= 0.97) name = 'New Moon';
  else if (phase < 0.22) name = 'Waxing Crescent';
  else if (phase < 0.28) name = 'First Quarter';
  else if (phase < 0.47) name = 'Waxing Gibbous';
  else if (phase < 0.53) name = 'Full Moon';
  else if (phase < 0.72) name = 'Waning Gibbous';
  else if (phase < 0.78) name = 'Last Quarter';
  else name = 'Waning Crescent';
  return { phase, illuminationPct, name };
}

export interface BloomingHabitSummary {
  id: string;
  owner: Identity;
  text: string;
  bestStreak: number;
  stage: 0 | 1 | 2 | 3 | 4;
}

export interface Wrapped2026Analytics {
  entriesUsed: StarEntry[];
  isFilteredTo2026: boolean;
  totalStars: number;
  countA: number;
  countB: number;
  pctA: number;
  pctB: number;
  hourCounts: number[];
  monthCounts: number[];
  peakHour: number;
  peakHourLabel: string;
  peakHourCount: number;
  busiestMonthLabel: string;
  busiestMonthCount: number;
  longestStreak: number;
  firstStar: StarEntry | null;
  finalStar: StarEntry | null;
  milestoneStars: StarEntry[];
  totalReasons: number;
  reasons2026: ReasonEntry[];
  totalHabits: number;
  totalCheers: number;
  topBloomingHabits: BloomingHabitSummary[];
}

export function compute2026Analytics(params: {
  entries: StarEntry[];
  reasons: ReasonEntry[];
  habits: {
    A: Record<string, Omit<HabitItem, 'id' | 'owner'>>;
    B: Record<string, Omit<HabitItem, 'id' | 'owner'>>;
  };
  checkins: {
    A: Record<string, Record<string, boolean | number>>;
    B: Record<string, Record<string, boolean | number>>;
  };
  cheers: {
    A: Record<string, Record<string, CheerEntry>>;
    B: Record<string, Record<string, CheerEntry>>;
  };
}): Wrapped2026Analytics {
  const sortedAll = [...params.entries].sort((a, b) => a.time - b.time);
  const in2026 = sortedAll.filter((e) => new Date(e.time).getFullYear() === 2026);
  const entriesUsed = in2026.length > 0 ? in2026 : sortedAll;
  const isFilteredTo2026 = in2026.length > 0;

  const totalStars = entriesUsed.length;
  const countA = entriesUsed.filter((e) => e.who === 'A').length;
  const countB = totalStars - countA;
  const pctA = totalStars > 0 ? Math.round((countA / totalStars) * 100) : 50;
  const pctB = totalStars > 0 ? 100 - pctA : 50;

  const hourCounts = new Array<number>(24).fill(0);
  const monthCounts = new Array<number>(12).fill(0);

  for (const entry of entriesUsed) {
    const d = new Date(entry.time);
    hourCounts[d.getHours()] += 1;
    monthCounts[d.getMonth()] += 1;
  }

  let peakHour = 0;
  let peakHourCount = 0;
  for (let h = 0; h < 24; h++) {
    if (hourCounts[h] > peakHourCount) {
      peakHourCount = hourCounts[h];
      peakHour = h;
    }
  }

  let busiestMonthIdx = 0;
  let busiestMonthCount = 0;
  for (let m = 0; m < 12; m++) {
    if (monthCounts[m] > busiestMonthCount) {
      busiestMonthCount = monthCounts[m];
      busiestMonthIdx = m;
    }
  }

  const longestStreak = computeLongestStreak(entriesUsed);
  const firstStar = entriesUsed.length > 0 ? entriesUsed[0] : null;
  const finalStar = entriesUsed.length > 0 ? entriesUsed[entriesUsed.length - 1] : null;
  const milestoneStars = entriesUsed.filter((e) => Boolean(e.milestoneLabel || e.countLabel));

  const reasonsIn2026 = params.reasons.filter((r) => new Date(r.time).getFullYear() === 2026);
  const reasons2026 = reasonsIn2026.length > 0 ? reasonsIn2026 : params.reasons;

  const habitsList: BloomingHabitSummary[] = [];
  (['A', 'B'] as Identity[]).forEach((owner) => {
    const map = params.habits[owner] || {};
    Object.entries(map).forEach(([id, h]) => {
      const checkMap = params.checkins[owner]?.[id];
      const bestStreak = computeHabitBestStreak(checkMap, h.type === 'counter' ? h.target : undefined);
      habitsList.push({
        id,
        owner,
        text: h.text,
        bestStreak,
        stage: getStageFromStreak(bestStreak),
      });
    });
  });

  habitsList.sort((a, b) => b.bestStreak - a.bestStreak);

  let totalCheers = 0;
  (['A', 'B'] as Identity[]).forEach((owner) => {
    const ownerCheers = params.cheers[owner] || {};
    Object.values(ownerCheers).forEach((dateMap) => {
      totalCheers += Object.keys(dateMap || {}).length;
    });
  });

  return {
    entriesUsed,
    isFilteredTo2026,
    totalStars,
    countA,
    countB,
    pctA,
    pctB,
    hourCounts,
    monthCounts,
    peakHour,
    peakHourLabel: totalStars > 0 ? formatHourLabel(peakHour) : '—',
    peakHourCount,
    busiestMonthLabel: busiestMonthCount > 0 ? MONTH_LONG[busiestMonthIdx] : '—',
    busiestMonthCount,
    longestStreak,
    firstStar,
    finalStar,
    milestoneStars,
    totalReasons: reasons2026.length,
    reasons2026,
    totalHabits: habitsList.length,
    totalCheers,
    topBloomingHabits: habitsList.slice(0, 4),
  };
}

export interface CountdownParts {
  isUnlocked: boolean;
  totalMs: number;
  days: number;
  hours: string;
  minutes: string;
  seconds: string;
  formattedHHMMSS: string;
}

export function computeCountdown(unlockDateIso: string, nowMs: number): CountdownParts {
  const targetMs = new Date(unlockDateIso).getTime();
  if (Number.isNaN(targetMs) || nowMs >= targetMs) {
    return {
      isUnlocked: true,
      totalMs: 0,
      days: 0,
      hours: '00',
      minutes: '00',
      seconds: '00',
      formattedHHMMSS: '00:00:00',
    };
  }
  const diff = targetMs - nowMs;
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const totalHours = Math.floor(totalSeconds / 3600);
  const hoursInDay = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const displayHours = days > 0 ? pad2(hoursInDay) : pad2(totalHours);

  return {
    isUnlocked: false,
    totalMs: diff,
    days,
    hours: displayHours,
    minutes: pad2(mins),
    seconds: pad2(secs),
    formattedHHMMSS: `${pad2(totalHours)}:${pad2(mins)}:${pad2(secs)}`,
  };
}

export interface Constellation2027Point {
  x: number;
  y: number;
  digitIndex: number;
  role: 'anchor' | 'ribbon' | 'halo';
  strokeT: number;
  bayerLabel?: string;
}

export interface Constellation2027DigitCenter {
  x: number;
  y: number;
  radius: number;
  digit: '2' | '0' | '7';
  chapter: Exclude<ChapterId, 'hub'>;
  label: string;
}

export interface Constellation2027Result {
  points: Constellation2027Point[];
  edges: Array<[number, number]>;
  trussEdges: Array<[number, number]>;
  haloEdges: Array<[number, number]>;
  /** Smooth arc-length Bezier polylines (one per digit '2','0','2','7') for silk-smooth calligraphic rendering */
  digitPaths: Array<{ closed: boolean; pts: Array<[number, number]> }>;
  bounds: {
    cx: number;
    cy: number;
    width: number;
    height: number;
    startX: number;
    startY: number;
    digitW: number;
    gap: number;
    digitCenters: Constellation2027DigitCenter[];
  };
}

export interface ChapterIntroStarTarget {
  participates: boolean;
  isAnchor: boolean;
  glyphX: number;
  glyphY: number;
  motifX: number;
  motifY: number;
  orderT: number;
}

export interface ChapterIntroTargets {
  chapter: ChapterId;
  centerX: number;
  centerY: number;
  glyphScale: number;
  points: ChapterIntroStarTarget[];
  glyphEdges: Array<[number, number]>;
  motifEdges: Array<[number, number]>;
  /** Smooth Bezier polyline of the gathered focal numeral */
  glyphPath: { closed: boolean; pts: Array<[number, number]> } | null;
}

interface CubicSegment {
  p0: [number, number];
  p1: [number, number];
  p2: [number, number];
  p3: [number, number];
  /** Calligraphic stroke thickness (in unit digit space) at start, mid, and end */
  w0: number;
  wMid: number;
  w1: number;
}

interface SampledStrokePoint {
  x: number;
  y: number;
  nx: number; // unit normal x
  ny: number; // unit normal y
  weight: number;
  t: number; // 0..1 along entire digit
}

function evalCubic(seg: CubicSegment, t: number): [number, number] {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return [
    uuu * seg.p0[0] + 3 * uu * t * seg.p1[0] + 3 * u * tt * seg.p2[0] + ttt * seg.p3[0],
    uuu * seg.p0[1] + 3 * uu * t * seg.p1[1] + 3 * u * tt * seg.p2[1] + ttt * seg.p3[1],
  ];
}

function evalCubicTangent(seg: CubicSegment, t: number): [number, number] {
  const u = 1 - t;
  const dx =
    3 * u * u * (seg.p1[0] - seg.p0[0]) +
    6 * u * t * (seg.p2[0] - seg.p1[0]) +
    3 * t * t * (seg.p3[0] - seg.p2[0]);
  const dy =
    3 * u * u * (seg.p1[1] - seg.p0[1]) +
    6 * u * t * (seg.p2[1] - seg.p1[1]) +
    3 * t * t * (seg.p3[1] - seg.p2[1]);
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

function evalWeight(seg: CubicSegment, t: number): number {
  const u = 1 - t;
  return u * u * seg.w0 + 2 * u * t * seg.wMid + t * t * seg.w1;
}

/** Graceful editorial italic slant (~8 deg) matching OurSky's Fraunces display numerals */
function applyItalicShear(x: number, y: number): [number, number] {
  return [x + (0.5 - y) * 0.135, y];
}

/** High-contrast calligraphic cubic Bezier strokes for editorial numerals '2', '0', '7' */
function getEditorialDigitSpec(digit: '2' | '0' | '7'): {
  segments: CubicSegment[];
  closed: boolean;
  anchorTs: number[];
  trussPairs: Array<[number, number]>;
  primeAnchorIdx: number;
} {
  if (digit === '0') {
    // Refined Didone/Fraunces italic oval: thin crests, sculptural side bowls
    const cx = 0.5;
    const cy = 0.5;
    const rx = 0.39;
    const ry = 0.47;
    const k = 0.5523;
    return {
      closed: true,
      segments: [
        {
          p0: [cx, cy - ry],
          p1: [cx + rx * k, cy - ry],
          p2: [cx + rx, cy - ry * k],
          p3: [cx + rx, cy],
          w0: 0.014,
          wMid: 0.036,
          w1: 0.056,
        },
        {
          p0: [cx + rx, cy],
          p1: [cx + rx, cy + ry * k],
          p2: [cx + rx * k, cy + ry],
          p3: [cx, cy + ry],
          w0: 0.056,
          wMid: 0.036,
          w1: 0.014,
        },
        {
          p0: [cx, cy + ry],
          p1: [cx - rx * k, cy + ry],
          p2: [cx - rx, cy + ry * k],
          p3: [cx - rx, cy],
          w0: 0.014,
          wMid: 0.036,
          w1: 0.056,
        },
        {
          p0: [cx - rx, cy],
          p1: [cx - rx, cy - ry * k],
          p2: [cx - rx * k, cy - ry],
          p3: [cx, cy - ry],
          w0: 0.056,
          wMid: 0.036,
          w1: 0.014,
        },
      ],
      anchorTs: [0, 0.083, 0.167, 0.25, 0.333, 0.417, 0.5, 0.583, 0.667, 0.75, 0.833, 0.917],
      trussPairs: [
        [0, 3],
        [3, 6],
        [6, 9],
        [9, 0],
        [2, 8],
      ],
      primeAnchorIdx: 0,
    };
  }

  if (digit === '7') {
    // Editorial serif '7': crisp hanging beak, subtle arched crossbar, graceful tapering downstroke
    return {
      closed: false,
      segments: [
        {
          // Hanging serif beak into top-left corner
          p0: [0.09, 0.17],
          p1: [0.11, 0.09],
          p2: [0.14, 0.05],
          p3: [0.22, 0.045],
          w0: 0.014,
          wMid: 0.022,
          w1: 0.028,
        },
        {
          // Architectural horizontal top bar with subtle calligraphic swell
          p0: [0.22, 0.045],
          p1: [0.46, 0.035],
          p2: [0.72, 0.052],
          p3: [0.92, 0.04],
          w0: 0.028,
          wMid: 0.038,
          w1: 0.048,
        },
        {
          // Sweeping concave editorial downstroke from apex to sharp base finial
          p0: [0.92, 0.04],
          p1: [0.71, 0.3],
          p2: [0.51, 0.62],
          p3: [0.35, 0.96],
          w0: 0.046,
          wMid: 0.042,
          w1: 0.016,
        },
      ],
      anchorTs: [0, 0.1, 0.28, 0.44, 0.58, 0.74, 0.88, 1],
      trussPairs: [
        [1, 3],
        [2, 4],
        [3, 5],
      ],
      primeAnchorIdx: 3,
    };
  }

  // Editorial italic serif '2': teardrop entry, sweeping sculpted upper bowl, graceful S-diagonal, architectural base & upturned terminal
  return {
    closed: false,
    segments: [
      {
        // Upper bowl entry up to thin crest and into bold right shoulder
        p0: [0.15, 0.27],
        p1: [0.17, 0.04],
        p2: [0.64, -0.02],
        p3: [0.83, 0.19],
        w0: 0.024,
        wMid: 0.022,
        w1: 0.056,
      },
      {
        // Sculptural right shoulder sweeping diagonally to crisp lower-left apex
        p0: [0.83, 0.19],
        p1: [0.95, 0.39],
        p2: [0.43, 0.67],
        p3: [0.09, 0.95],
        w0: 0.056,
        wMid: 0.036,
        w1: 0.022,
      },
      {
        // Crisp horizontal baseline with delicate calligraphic swell
        p0: [0.09, 0.95],
        p1: [0.35, 0.935],
        p2: [0.66, 0.96],
        p3: [0.88, 0.945],
        w0: 0.024,
        wMid: 0.042,
        w1: 0.026,
      },
      {
        // Upturned serif terminal finial
        p0: [0.88, 0.945],
        p1: [0.92, 0.92],
        p2: [0.94, 0.88],
        p3: [0.95, 0.82],
        w0: 0.024,
        wMid: 0.016,
        w1: 0.012,
      },
    ],
    anchorTs: [0, 0.08, 0.17, 0.27, 0.37, 0.5, 0.63, 0.74, 0.84, 0.93, 1],
    trussPairs: [
      [0, 3],
      [1, 4],
      [3, 5],
      [5, 7],
      [6, 9],
    ],
    primeAnchorIdx: 3,
  };
}

/** Build an arc-length parameterized lookup table for a multi-segment cubic Bezier glyph */
function buildArcLengthTable(segments: CubicSegment[], stepsPerSeg = 48): Array<{
  dist: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
  weight: number;
}> {
  const table: Array<{ dist: number; x: number; y: number; nx: number; ny: number; weight: number }> = [];
  let accDist = 0;
  let prevX = 0;
  let prevY = 0;

  segments.forEach((seg, sIdx) => {
    for (let i = sIdx === 0 ? 0 : 1; i <= stepsPerSeg; i++) {
      const localT = i / stepsPerSeg;
      const [rx, ry] = evalCubic(seg, localT);
      const [sx, sy] = applyItalicShear(rx, ry);
      const [tx, ty] = evalCubicTangent(seg, localT);
      // Transform tangent by italic shear matrix [[1, -0.135], [0, 1]]
      const stx = tx - ty * 0.135;
      const sty = ty;
      const tLen = Math.hypot(stx, sty) || 1;
      const nx = -sty / tLen;
      const ny = stx / tLen;
      const weight = evalWeight(seg, localT);

      if (table.length > 0) {
        accDist += Math.hypot(sx - prevX, sy - prevY);
      }
      prevX = sx;
      prevY = sy;
      table.push({ dist: accDist, x: sx, y: sy, nx, ny, weight });
    }
  });

  return table;
}

function sampleAtNormalizedDist(
  table: Array<{ dist: number; x: number; y: number; nx: number; ny: number; weight: number }>,
  u: number
): SampledStrokePoint {
  if (table.length === 0) {
    return { x: 0.5, y: 0.5, nx: 0, ny: 1, weight: 0.02, t: u };
  }
  const totalLen = table[table.length - 1].dist || 1;
  const target = Math.max(0, Math.min(1, u)) * totalLen;
  let lo = 0;
  let hi = table.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (table[mid].dist < target) lo = mid;
    else hi = mid;
  }
  const a = table[lo];
  const b = table[hi];
  const span = b.dist - a.dist;
  const frac = span > 1e-6 ? (target - a.dist) / span : 0;
  return {
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
    nx: a.nx + (b.nx - a.nx) * frac,
    ny: a.ny + (b.ny - a.ny) * frac,
    weight: a.weight + (b.weight - a.weight) * frac,
    t: u,
  };
}

/**
 * Maps `count` real stars into an astronomical star-atlas '2 0 2 7' constellation:
 * - Tier 1 ('anchor'): Primary star-chart keypoints with exact calligraphic vertices & Bayer labels
 * - Tier 2 ('ribbon'): Pinpoint stardust sculpted across high-contrast italic serif stroke widths
 * - Tier 3 ('halo'): Ambient deep-sky stars framing the constellation so the sky stays alive
 */
export function generateConstellation2027(
  count: number,
  width: number,
  height: number
): Constellation2027Result {
  const emptyBounds = {
    cx: width / 2,
    cy: height / 2,
    width: 0,
    height: 0,
    startX: width / 2,
    startY: height / 2,
    digitW: 0,
    gap: 0,
    digitCenters: [] as Constellation2027DigitCenter[],
  };
  if (count <= 0 || width <= 0 || height <= 0) {
    return { points: [], edges: [], trussEdges: [], haloEdges: [], digitPaths: [], bounds: emptyBounds };
  }

  const digits: Array<'2' | '0' | '7'> = ['2', '0', '2', '7'];
  const digitMeta: Array<{ chapter: Exclude<ChapterId, 'hub'>; label: string }> = [
    { chapter: 'wrapped', label: 'OBSERVATORY' },
    { chapter: 'highlights', label: 'DARKROOM' },
    { chapter: 'bucketlist', label: 'GARDEN' },
    { chapter: 'letter', label: 'LETTER' },
  ];
  const bayerLabels = ['α', 'β', 'γ', 'δ'];
  const specs = digits.map((d) => getEditorialDigitSpec(d));
  const tables = specs.map((spec) => buildArcLengthTable(spec.segments));

  const isMobile = width < 640;
  const totalWidth = isMobile ? Math.min(width * 0.88, 344) : Math.min(width * 0.68, 790);
  const gap = totalWidth * (isMobile ? 0.06 : 0.068);
  const digitW = (totalWidth - gap * 3) / 4;
  const digitH = Math.min(height * (isMobile ? 0.25 : 0.37), digitW * 1.56);
  const startX = (width - totalWidth) / 2;
  const startY = (height - digitH) / 2 - (isMobile ? height * 0.035 : height * 0.035);
  const cx = startX + totalWidth / 2;
  const cy = startY + digitH / 2;

  const digitCenters: Constellation2027DigitCenter[] = digits.map((digit, dIdx) => ({
    x: startX + dIdx * (digitW + gap) + digitW * 0.5,
    y: startY + digitH * 0.5,
    radius: Math.max(digitW, digitH) * 0.56,
    digit,
    chapter: digitMeta[dIdx].chapter,
    label: digitMeta[dIdx].label,
  }));

  const points: Constellation2027Point[] = [];
  const edges: Array<[number, number]> = [];
  const trussEdges: Array<[number, number]> = [];
  const haloEdges: Array<[number, number]> = [];

  const clampX = (x: number) => Math.max(10, Math.min(width - 10, x));
  const clampY = (y: number) => Math.max(10, Math.min(height - 10, y));

  // Total anchor stars across the 4 digits (9 + 8 + 9 + 8 = 34)
  const totalAnchorsNeeded = specs.reduce((s, sp) => s + sp.anchorTs.length, 0);
  const useThreeTier = count >= totalAnchorsNeeded + 16;

  // Reserve ~34% of stars for the ambient deep-sky framing halo so the sky never empties into a void
  const haloCount = useThreeTier ? Math.round(count * 0.34) : 0;
  const glyphBudget = count - haloCount;

  // 1. Place Tier 1 Primary Anchor Stars first (or scaled subset if count is very small)
  const anchorIndicesByDigit: number[][] = [[], [], [], []];
  if (useThreeTier) {
    specs.forEach((spec, dIdx) => {
      const ox = startX + dIdx * (digitW + gap);
      const table = tables[dIdx];
      spec.anchorTs.forEach((u, aIdx) => {
        const pt = sampleAtNormalizedDist(table, u);
        const idx = points.length;
        anchorIndicesByDigit[dIdx].push(idx);
        points.push({
          x: clampX(ox + pt.x * digitW),
          y: clampY(startY + pt.y * digitH),
          digitIndex: dIdx,
          role: 'anchor',
          strokeT: u,
          bayerLabel: aIdx === spec.primeAnchorIdx ? bayerLabels[dIdx] : undefined,
        });
      });

      const anchors = anchorIndicesByDigit[dIdx];
      for (let i = 0; i < anchors.length - 1; i++) {
        edges.push([anchors[i], anchors[i + 1]]);
      }
      if (spec.closed && anchors.length > 2) {
        edges.push([anchors[anchors.length - 1], anchors[0]]);
      }
      spec.trussPairs.forEach(([ia, ib]) => {
        if (anchors[ia] !== undefined && anchors[ib] !== undefined) {
          trussEdges.push([anchors[ia], anchors[ib]]);
        }
      });
    });
  }

  // 2. Place Tier 2 Calligraphic Stardust Ribbon Stars across variable stroke widths
  const ribbonBudget = Math.max(0, glyphBudget - points.length);
  const weights = [0.27, 0.255, 0.27, 0.205];
  const ribbonAlloc = weights.map((w) => Math.floor(ribbonBudget * w));
  let allocated = ribbonAlloc.reduce((s, n) => s + n, 0);
  let cursor = 0;
  while (allocated < ribbonBudget) {
    ribbonAlloc[cursor % 4] += 1;
    allocated += 1;
    cursor += 1;
  }

  const strokeScale = isMobile ? digitW * 0.34 : digitW * 0.42;

  const digitPaths: Array<{ closed: boolean; pts: Array<[number, number]> }> = digits.map(
    (_, dIdx) => {
      const ox = startX + dIdx * (digitW + gap);
      const table = tables[dIdx];
      const spec = specs[dIdx];
      const samples = 52;
      const pts: Array<[number, number]> = [];
      for (let s = 0; s <= samples; s++) {
        const u = s / samples;
        const sp = sampleAtNormalizedDist(table, u);
        pts.push([clampX(ox + sp.x * digitW), clampY(startY + sp.y * digitH)]);
      }
      return { closed: spec.closed, pts };
    }
  );

  digits.forEach((_, dIdx) => {
    const n = ribbonAlloc[dIdx];
    const ox = startX + dIdx * (digitW + gap);
    const table = tables[dIdx];
    const spec = specs[dIdx];
    const baseIdx = points.length;

    for (let i = 0; i < n; i++) {
      // Slightly organic quasi-uniform spacing along the Bezier spine
      const baseU = spec.closed ? i / Math.max(1, n) : (i + 0.5) / Math.max(1, n);
      const jitterU = (seededRandom(dIdx * 997 + i * 31 + 17) - 0.5) * (0.45 / Math.max(1, n));
      const u = Math.max(0, Math.min(1, baseU + jitterU));
      const sp = sampleAtNormalizedDist(table, u);

      // Calligraphic normal spread: triangular distribution weighted by local stroke thickness
      const r1 = seededRandom(dIdx * 1301 + i * 47 + 5);
      const r2 = seededRandom(dIdx * 1301 + i * 47 + 19);
      const tri = r1 + r2 - 1; // [-1, 1], denser near sculptural spine
      const normalOffset = tri * sp.weight * strokeScale;
      const microTan = (seededRandom(dIdx * 719 + i * 53 + 9) - 0.5) * (isMobile ? 1.1 : 1.8);

      const x = ox + sp.x * digitW + sp.nx * normalOffset + microTan;
      const y = startY + sp.y * digitH + sp.ny * normalOffset + microTan * 0.6;

      points.push({
        x: clampX(x),
        y: clampY(y),
        digitIndex: dIdx,
        role: useThreeTier ? 'ribbon' : 'anchor',
        strokeT: u,
      });
    }

    // Fallback skeleton edges if count was too small for 3-tier anchors
    if (!useThreeTier && n > 1) {
      for (let i = 0; i < n - 1; i++) {
        edges.push([baseIdx + i, baseIdx + i + 1]);
      }
      if (spec.closed && n > 2) {
        edges.push([baseIdx + n - 1, baseIdx]);
      }
    }
  });

  // 3. Place Tier 3 Deep-Sky Ambient Framing Halo Stars (outside the 2027 typography clear-zone)
  const haloStartIdx = points.length;
  const clearRx = totalWidth * 0.56;
  const clearRy = digitH * 0.68;

  for (let i = 0; i < haloCount; i++) {
    let hx = 0;
    let hy = 0;
    // Rejection-sample cleanly outside the elliptical 2027 clear zone so typography contrast stays razor-sharp
    for (let attempt = 0; attempt < 10; attempt++) {
      const rx = 0.04 + seededRandom(i * 67 + attempt * 13 + 301) * 0.92;
      const ry = 0.07 + seededRandom(i * 67 + attempt * 13 + 613) * 0.84;
      const candX = rx * width;
      const candY = ry * height;
      const normD = Math.hypot((candX - cx) / Math.max(1, clearRx), (candY - cy) / Math.max(1, clearRy));
      hx = candX;
      hy = candY;
      if (normD > 1.08) break;
    }
    const digitIndex = Math.max(0, Math.min(3, Math.floor((hx / Math.max(1, width)) * 4)));
    points.push({
      x: clampX(hx),
      y: clampY(hy),
      digitIndex,
      role: 'halo',
      strokeT: seededRandom(i * 29 + 7),
    });
  }

  // Connect ~18 subtle deep-sky constellation filaments among neighboring halo stars
  const haloMaxDist = Math.min(155, Math.max(92, width * 0.13));
  for (let i = haloStartIdx; i < points.length && haloEdges.length < 22; i++) {
    let bestJ = -1;
    let bestD = haloMaxDist;
    for (let j = i + 1; j < points.length; j++) {
      const d = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y);
      if (d > 26 && d < bestD) {
        bestD = d;
        bestJ = j;
      }
    }
    if (bestJ !== -1) {
      haloEdges.push([i, bestJ]);
    }
  }

  return {
    points,
    edges,
    trussEdges,
    haloEdges,
    digitPaths,
    bounds: {
      cx,
      cy,
      width: totalWidth,
      height: digitH,
      startX,
      startY,
      digitW,
      gap,
      digitCenters,
    },
  };
}

/**
 * Generates deterministic star-gathering choreography targets for chapter transitions:
 * Phase 1 ('glyph'): A lush cluster of real sky stars sweeps in to sculpt the chapter's numeral ('2', '0', '2', '7')
 * Phase 2 ('motif'): Those same gathered stars bloom/morph into a signature visual preview of what that chapter does:
 *   - 'wrapped' (2): Polar astrolabe orbit & radar sweep
 *   - 'highlights' (0): 35mm darkroom viewfinder frame & aperture iris
 *   - 'bucketlist' (2): Rising botanical stem, leaves & blooming flower crown
 *   - 'letter' (7): Concentric spinning vinyl grooves & diagonal gliding thread
 *   - 'hub': 4-point celestial compass diamond returning to all four doors
 */
export function generateChapterIntroTargets(
  chapter: ChapterId,
  starCount: number,
  width: number,
  height: number
): ChapterIntroTargets {
  const cx = width / 2;
  const cy = height / 2;
  const isMobile = width < 640;
  const glyphH = Math.min(height * (isMobile ? 0.3 : 0.34), isMobile ? 210 : 270);
  const glyphW = glyphH * 0.66;
  const motifR = Math.min(width, height) * (isMobile ? 0.32 : 0.27);

  if (starCount <= 0 || width <= 0 || height <= 0) {
    return {
      chapter,
      centerX: cx,
      centerY: cy,
      glyphScale: glyphH,
      points: [],
      glyphEdges: [],
      motifEdges: [],
      glyphPath: null,
    };
  }

  const clampX = (x: number) => Math.max(12, Math.min(width - 12, x));
  const clampY = (y: number) => Math.max(12, Math.min(height - 12, y));

  const points: ChapterIntroStarTarget[] = Array.from({ length: starCount }, () => ({
    participates: false,
    isAnchor: false,
    glyphX: cx,
    glyphY: cy,
    motifX: cx,
    motifY: cy,
    orderT: 0,
  }));

  // Choose an evenly distributed lush subset of stars (up to 112) so the gathered numeral & motif are unmistakable
  const desiredGather = Math.min(starCount, chapter === 'hub' ? 56 : 112);
  const pickedIndices: number[] = [];
  if (desiredGather === starCount) {
    for (let i = 0; i < starCount; i++) pickedIndices.push(i);
  } else {
    const stride = starCount / desiredGather;
    for (let k = 0; k < desiredGather; k++) {
      const idx = Math.min(starCount - 1, Math.floor(k * stride + seededRandom(k * 17 + 3) * (stride * 0.45)));
      if (!points[idx].participates) {
        points[idx].participates = true;
        pickedIndices.push(idx);
      }
    }
    // Fill any rounding shortfall
    for (let i = 0; i < starCount && pickedIndices.length < desiredGather; i++) {
      if (!points[i].participates) {
        points[i].participates = true;
        pickedIndices.push(i);
      }
    }
  }

  const n = pickedIndices.length;
  const glyphEdges: Array<[number, number]> = [];
  const motifEdges: Array<[number, number]> = [];
  let glyphPath: { closed: boolean; pts: Array<[number, number]> } | null = null;

  // 1. Compute Glyph Positions (Phase 1: Sculpted Single Numeral or Hub Compass)
  const digitMap: Record<Exclude<ChapterId, 'hub'>, '2' | '0' | '7'> = {
    wrapped: '2',
    highlights: '0',
    bucketlist: '2',
    letter: '7',
  };

  if (chapter === 'hub') {
    // 4-point celestial compass diamond returning cleanly to 2 · 0 · 2 · 7
    const anchorCount = Math.min(8, n);
    const diamondR = glyphH * 0.44;
    for (let k = 0; k < n; k++) {
      const idx = pickedIndices[k];
      const u = k / Math.max(1, n);
      const isAnchor = k < anchorCount;
      const angle = (k / Math.max(1, isAnchor ? anchorCount : n - anchorCount)) * Math.PI * 2 - Math.PI / 2;
      const r = isAnchor ? (k % 2 === 0 ? diamondR : diamondR * 0.46) : diamondR * (0.62 + seededRandom(k * 19 + 5) * 0.35);
      points[idx].participates = true;
      points[idx].isAnchor = isAnchor;
      points[idx].glyphX = clampX(cx + Math.cos(angle) * r);
      points[idx].glyphY = clampY(cy + Math.sin(angle) * r);
      points[idx].orderT = u;
      // Motif: 4 horizontal doors aligned across the horizon
      const doorIdx = k % 4;
      const doorSpread = Math.min(width * 0.68, 520);
      const dx = cx - doorSpread / 2 + (doorIdx / 3) * doorSpread;
      const jitterA = seededRandom(k * 23 + 11) * Math.PI * 2;
      const jitterR = isAnchor ? 0 : 12 + seededRandom(k * 31 + 7) * 26;
      points[idx].motifX = clampX(dx + Math.cos(jitterA) * jitterR);
      points[idx].motifY = clampY(cy + Math.sin(jitterA) * jitterR * 0.65);
    }
    for (let a = 0; a < anchorCount; a++) {
      glyphEdges.push([pickedIndices[a], pickedIndices[(a + 1) % anchorCount]]);
    }
    for (let a = 0; a < Math.min(3, anchorCount - 1); a++) {
      motifEdges.push([pickedIndices[a], pickedIndices[a + 1]]);
    }
  } else {
    const spec = getEditorialDigitSpec(digitMap[chapter]);
    const table = buildArcLengthTable(spec.segments, 44);
    const ox = cx - glyphW / 2;
    const oy = cy - glyphH / 2 - (isMobile ? 22 : 26);
    const anchorCount = Math.min(spec.anchorTs.length, n);
    const strokeSpread = glyphW * 0.32;

    const pathPts: Array<[number, number]> = [];
    for (let s = 0; s <= 48; s++) {
      const sp = sampleAtNormalizedDist(table, s / 48);
      pathPts.push([clampX(ox + sp.x * glyphW), clampY(oy + sp.y * glyphH)]);
    }
    glyphPath = { closed: spec.closed, pts: pathPts };

    // Assign anchors first for crisp constellation skeleton
    for (let a = 0; a < anchorCount; a++) {
      const idx = pickedIndices[a];
      const u = spec.anchorTs[a];
      const sp = sampleAtNormalizedDist(table, u);
      points[idx].participates = true;
      points[idx].isAnchor = true;
      points[idx].glyphX = clampX(ox + sp.x * glyphW);
      points[idx].glyphY = clampY(oy + sp.y * glyphH);
      points[idx].orderT = u;
    }

    for (let a = 0; a < anchorCount - 1; a++) {
      glyphEdges.push([pickedIndices[a], pickedIndices[a + 1]]);
    }
    if (spec.closed && anchorCount > 2) {
      glyphEdges.push([pickedIndices[anchorCount - 1], pickedIndices[0]]);
    }

    // Assign calligraphic ribbon stardust along the numeral
    const ribbonCount = n - anchorCount;
    for (let r = 0; r < ribbonCount; r++) {
      const idx = pickedIndices[anchorCount + r];
      const u = spec.closed ? r / Math.max(1, ribbonCount) : (r + 0.5) / Math.max(1, ribbonCount);
      const sp = sampleAtNormalizedDist(table, u);
      const tri = seededRandom(r * 41 + 7) + seededRandom(r * 41 + 29) - 1;
      const offset = tri * sp.weight * strokeSpread;
      points[idx].participates = true;
      points[idx].isAnchor = false;
      points[idx].glyphX = clampX(ox + sp.x * glyphW + sp.nx * offset);
      points[idx].glyphY = clampY(oy + sp.y * glyphH + sp.ny * offset);
      points[idx].orderT = u;
    }

    // 2. Compute Tailored Chapter Motif Positions (Phase 2: What that page does!)
    if (chapter === 'wrapped') {
      // Polar astrolabe reticle & 2026 Celestial Fingerprint rings
      for (let k = 0; k < n; k++) {
        const idx = pickedIndices[k];
        if (k < anchorCount) {
          // Outer astrolabe compass ring
          const ang = (k / anchorCount) * Math.PI * 2 - Math.PI / 2;
          points[idx].motifX = clampX(cx + Math.cos(ang) * motifR);
          points[idx].motifY = clampY(cy + Math.sin(ang) * motifR);
        } else {
          // Inner orbital rings + radial sweep arm
          const local = k - anchorCount;
          if (local < 12) {
            const frac = (local + 1) / 12;
            const sweepAng = -Math.PI * 0.25;
            points[idx].motifX = clampX(cx + Math.cos(sweepAng) * motifR * frac);
            points[idx].motifY = clampY(cy + Math.sin(sweepAng) * motifR * frac);
          } else {
            const ringFrac = local % 2 === 0 ? 0.64 : 0.36;
            const ang = ((local - 12) / Math.max(1, ribbonCount - 12)) * Math.PI * 2;
            points[idx].motifX = clampX(cx + Math.cos(ang) * motifR * ringFrac);
            points[idx].motifY = clampY(cy + Math.sin(ang) * motifR * ringFrac);
          }
        }
      }
      for (let a = 0; a < anchorCount; a++) {
        motifEdges.push([pickedIndices[a], pickedIndices[(a + 1) % anchorCount]]);
      }
    } else if (chapter === 'highlights') {
      // 35mm darkroom viewfinder frame + inner camera aperture ring
      const frameW = Math.min(width * 0.68, 420);
      const frameH = frameW * 0.64;
      const halfW = frameW / 2;
      const halfH = frameH / 2;
      const perimeterPoint = (t: number): [number, number] => {
        const p = ((t % 1) + 1) % 1;
        if (p < 0.25) return [cx - halfW + (p / 0.25) * frameW, cy - halfH];
        if (p < 0.5) return [cx + halfW, cy - halfH + ((p - 0.25) / 0.25) * frameH];
        if (p < 0.75) return [cx + halfW - ((p - 0.5) / 0.25) * frameW, cy + halfH];
        return [cx - halfW, cy + halfH - ((p - 0.75) / 0.25) * frameH];
      };
      for (let k = 0; k < n; k++) {
        const idx = pickedIndices[k];
        if (k < anchorCount) {
          const [fx, fy] = perimeterPoint(k / anchorCount);
          points[idx].motifX = clampX(fx);
          points[idx].motifY = clampY(fy);
        } else {
          const local = k - anchorCount;
          if (local % 2 === 0) {
            const [fx, fy] = perimeterPoint(local / Math.max(1, ribbonCount));
            points[idx].motifX = clampX(fx);
            points[idx].motifY = clampY(fy);
          } else {
            // Inner camera lens iris circle
            const ang = (local / Math.max(1, ribbonCount)) * Math.PI * 2;
            const irisR = Math.min(halfW, halfH) * 0.56;
            points[idx].motifX = clampX(cx + Math.cos(ang) * irisR);
            points[idx].motifY = clampY(cy + Math.sin(ang) * irisR);
          }
        }
      }
      for (let a = 0; a < anchorCount; a++) {
        motifEdges.push([pickedIndices[a], pickedIndices[(a + 1) % anchorCount]]);
      }
    } else if (chapter === 'bucketlist') {
      // Rising botanical horizon dome + central stem & twin curling leaves + bloom crown
      const domeRx = Math.min(width * 0.38, 250);
      const domeRy = motifR * 0.92;
      const baseY = cy + motifR * 0.42;
      for (let k = 0; k < n; k++) {
        const idx = pickedIndices[k];
        if (k < anchorCount) {
          // Graceful arch dome over the garden
          const frac = k / Math.max(1, anchorCount - 1);
          const ang = Math.PI + frac * Math.PI;
          points[idx].motifX = clampX(cx + Math.cos(ang) * domeRx);
          points[idx].motifY = clampY(baseY + Math.sin(ang) * domeRy);
        } else {
          const local = k - anchorCount;
          const frac = local / Math.max(1, ribbonCount - 1);
          if (frac < 0.34) {
            // Rising stem
            const sf = frac / 0.34;
            points[idx].motifX = clampX(cx + Math.sin(sf * Math.PI) * 5);
            points[idx].motifY = clampY(baseY - sf * domeRy * 0.78);
          } else if (frac < 0.66) {
            // Left & right curling botanical leaves
            const lf = (frac - 0.34) / 0.32;
            const side = local % 2 === 0 ? 1 : -1;
            const lx = cx + side * (14 + lf * domeRx * 0.34);
            const ly = baseY - domeRy * 0.36 - Math.sin(lf * Math.PI) * 32;
            points[idx].motifX = clampX(lx);
            points[idx].motifY = clampY(ly);
          } else {
            // 5-petal starlight bloom crown at apex
            const bf = (frac - 0.66) / 0.34;
            const ang = bf * Math.PI * 2;
            const petalR = 16 + 14 * Math.abs(Math.cos(ang * 2.5));
            points[idx].motifX = clampX(cx + Math.cos(ang) * petalR);
            points[idx].motifY = clampY(baseY - domeRy * 0.8 + Math.sin(ang) * petalR);
          }
        }
      }
      for (let a = 0; a < anchorCount - 1; a++) {
        motifEdges.push([pickedIndices[a], pickedIndices[a + 1]]);
      }
    } else {
      // 'letter' (7): Concentric spinning vinyl grooves + diagonal origami crane thread
      for (let k = 0; k < n; k++) {
        const idx = pickedIndices[k];
        if (k < anchorCount) {
          // Outer vinyl record platter perimeter
          const ang = (k / anchorCount) * Math.PI * 2 - Math.PI / 2;
          points[idx].motifX = clampX(cx + Math.cos(ang) * motifR);
          points[idx].motifY = clampY(cy + Math.sin(ang) * motifR);
        } else {
          const local = k - anchorCount;
          const frac = local / Math.max(1, ribbonCount - 1);
          if (frac < 0.28) {
            // Diagonal gliding crane / tonearm thread sweeping lower-left -> upper-right
            const tf = frac / 0.28;
            const spanX = motifR * 1.45;
            const spanY = motifR * 0.86;
            const tx = cx - spanX + tf * spanX * 2;
            const ty = cy + spanY - tf * spanY * 2 - Math.sin(tf * Math.PI) * 24;
            points[idx].motifX = clampX(tx);
            points[idx].motifY = clampY(ty);
          } else {
            // Concentric spiral vinyl grooves
            const gf = (frac - 0.28) / 0.72;
            const grooveR = motifR * (0.34 + (local % 3) * 0.2);
            const ang = gf * Math.PI * 4;
            points[idx].motifX = clampX(cx + Math.cos(ang) * grooveR);
            points[idx].motifY = clampY(cy + Math.sin(ang) * grooveR);
          }
        }
      }
      for (let a = 0; a < anchorCount; a++) {
        motifEdges.push([pickedIndices[a], pickedIndices[(a + 1) % anchorCount]]);
      }
    }
  }

  return {
    chapter,
    centerX: cx,
    centerY: cy,
    glyphScale: glyphH,
    points,
    glyphEdges,
    motifEdges,
    glyphPath,
  };
}

export interface PolarFingerprintPoint {
  id: string;
  x: number; // normalized [-1..1] around center
  y: number; // normalized [-1..1] around center
  angleRad: number;
  radius: number;
  who: Identity;
  time: number;
  note: string;
  milestoneLabel: string;
  isSpecial: boolean;
  month: number;
  hour: number;
}

/**
 * Generates a unique Polar Celestial Fingerprint for the couple's year:
 * Angle = exact day of the year (Jan 1 at 12 o'clock clockwise -> Dec 31)
 * Radius = exact time of day (midnight near center -> noon mid -> late night outer rim)
 */
export function computePolarFingerprint(entries: StarEntry[]): PolarFingerprintPoint[] {
  return entries.map((e, idx) => {
    const d = new Date(e.time);
    const yearStart = new Date(d.getFullYear(), 0, 1).getTime();
    const dayOfYear = Math.max(0, Math.min(365, (e.time - yearStart) / 86400000));
    const angleRad = (dayOfYear / 365.25) * Math.PI * 2 - Math.PI / 2;

    const hourFloat = d.getHours() + d.getMinutes() / 60;
    // Place hours radially between 0.24 and 0.92 with tiny deterministic offset to prevent exact overlap
    const jitter = (seededRandom(idx * 13 + 77) - 0.5) * 0.032;
    const radius = Math.max(0.2, Math.min(0.95, 0.24 + (hourFloat / 24) * 0.68 + jitter));

    return {
      id: e.id,
      x: Math.cos(angleRad) * radius,
      y: Math.sin(angleRad) * radius,
      angleRad,
      radius,
      who: e.who,
      time: e.time,
      note: e.note || '',
      milestoneLabel: e.milestoneLabel || e.countLabel || '',
      isSpecial: Boolean(e.milestoneLabel || e.countLabel),
      month: d.getMonth(),
      hour: d.getHours(),
    };
  });
}

export interface HourlySplitBucket {
  hour: number;
  countA: number;
  countB: number;
  total: number;
  sampleStar: StarEntry | null;
}

/** Per-hour split for the 24-Hour Circadian Star Clock */
export function computeHourlySplit(entries: StarEntry[]): HourlySplitBucket[] {
  const buckets: HourlySplitBucket[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    countA: 0,
    countB: 0,
    total: 0,
    sampleStar: null,
  }));

  for (const e of entries) {
    const h = new Date(e.time).getHours();
    const bucket = buckets[h];
    if (!bucket) continue;
    bucket.total += 1;
    if (e.who === 'A') bucket.countA += 1;
    else bucket.countB += 1;

    // Prefer a star with a written note or milestone label for the clock quote readout
    if (!bucket.sampleStar) {
      bucket.sampleStar = e;
    } else if (!bucket.sampleStar.note && e.note) {
      bucket.sampleStar = e;
    } else if (
      !bucket.sampleStar.milestoneLabel &&
      !bucket.sampleStar.note &&
      (e.milestoneLabel || e.countLabel)
    ) {
      bucket.sampleStar = e;
    }
  }

  return buckets;
}

export interface TimelineMonthTick {
  year: number;
  month: number;
  label: string;
  shortLabel: string;
  progress: number;
}

export interface ActiveTimelineBounds {
  minTs: number;
  maxTs: number;
  months: TimelineMonthTick[];
}

const MONTH_SHORT_UPPER = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

/**
 * Computes a tight timeline starting just before the first recorded star (in the month stars began)
 * through the latest recorded star, returning exact active month tick marks along [0..1].
 */
export function computeActiveTimelineBounds(entries: StarEntry[]): ActiveTimelineBounds {
  if (entries.length === 0) {
    const start2026 = new Date(2026, 0, 1, 0, 0, 0).getTime();
    const end2026 = new Date(2026, 11, 31, 23, 59, 59).getTime();
    const months: TimelineMonthTick[] = MONTH_SHORT_UPPER.map((label, m) => ({
      year: 2026,
      month: m,
      label,
      shortLabel: label[0],
      progress: m / 11,
    }));
    return { minTs: start2026, maxTs: end2026, months };
  }

  let firstTs = entries[0].time;
  let lastTs = entries[0].time;
  for (let i = 1; i < entries.length; i++) {
    if (entries[i].time < firstTs) firstTs = entries[i].time;
    if (entries[i].time > lastTs) lastTs = entries[i].time;
  }

  const firstDate = new Date(firstTs);
  const lastDate = new Date(lastTs);

  // Start cleanly in the month stars began, at most 36 hours before the very first star so playback feels immediate
  const monthStartTs = new Date(firstDate.getFullYear(), firstDate.getMonth(), 1, 0, 0, 0).getTime();
  const minTs = Math.max(monthStartTs, firstTs - 36 * 3600 * 1000);
  const maxTs = Math.max(lastTs + 12 * 3600 * 1000, minTs + 24 * 3600 * 1000);
  const span = Math.max(1, maxTs - minTs);

  // Build month ticks spanning only the active months from first star's month to last star's month
  const months: TimelineMonthTick[] = [];
  let cursorYear = firstDate.getFullYear();
  let cursorMonth = firstDate.getMonth();
  const endYear = lastDate.getFullYear();
  const endMonth = lastDate.getMonth();

  let guard = 0;
  while ((cursorYear < endYear || (cursorYear === endYear && cursorMonth <= endMonth)) && guard < 24) {
    guard += 1;
    const mStart = new Date(cursorYear, cursorMonth, 1, 0, 0, 0).getTime();
    const rawProg = (mStart - minTs) / span;
    const progress = months.length === 0 ? 0 : Math.max(0.02, Math.min(0.98, rawProg));
    const lbl = MONTH_SHORT_UPPER[cursorMonth];
    months.push({
      year: cursorYear,
      month: cursorMonth,
      label: lbl,
      shortLabel: lbl[0],
      progress,
    });
    cursorMonth += 1;
    if (cursorMonth > 11) {
      cursorMonth = 0;
      cursorYear += 1;
    }
  }

  return { minTs, maxTs, months };
}

export interface SpotlightMoment {
  starId: string;
  entry: StarEntry;
  kind: 'milestone' | 'message';
  badge: string;
  progress: number;
  pauseMs: number;
}

/**
 * Selects a curated chronological Spotlight Reel from real stars:
 * - Every highlighted milestone star (plus the very first star if unlabeled)
 * - Up to `maxMessages` well-spaced stars where Inno or Yuki left a real message,
 *   balanced across both people and across the active timeline.
 */
export function computeSpotlightMoments(
  entries: StarEntry[],
  minTs: number,
  maxTs: number,
  maxMessages = 8
): SpotlightMoment[] {
  if (entries.length === 0) return [];
  const sorted = [...entries].sort((a, b) => a.time - b.time);
  const span = Math.max(1, maxTs - minTs);
  const toProgress = (t: number) => Math.max(0, Math.min(1, (t - minTs) / span));

  const chosenIds = new Set<string>();
  const moments: SpotlightMoment[] = [];

  // 1. Always spotlight the very first star and every milestone/count-labeled star
  sorted.forEach((e, idx) => {
    const label = [e.milestoneLabel, e.countLabel].filter(Boolean).join(' · ');
    if (label || idx === 0) {
      chosenIds.add(e.id);
      moments.push({
        starId: e.id,
        entry: e,
        kind: 'milestone',
        badge: label ? `milestone · ${label}` : 'where our sky began',
        progress: toProgress(e.time),
        pauseMs: 1150,
      });
    }
  });

  // 2. Select up to `maxMessages` real message stars distributed smoothly across the timeline
  const notedCandidates = sorted.filter(
    (e) => !chosenIds.has(e.id) && (e.note || '').trim().length > 0
  );
  if (notedCandidates.length > 0 && maxMessages > 0) {
    const targetCount = Math.min(maxMessages, notedCandidates.length);
    const minSeparation = 0.045; // Avoid pausing twice within 4.5% of the timeline
    let preferWho: Identity = 'B';

    for (let slot = 0; slot < targetCount; slot++) {
      const slotStart = slot / targetCount;
      const slotEnd = (slot + 1) / targetCount;
      const slotCenter = (slotStart + slotEnd) / 2;

      const inSlot = notedCandidates.filter((e) => {
        if (chosenIds.has(e.id)) return false;
        const p = toProgress(e.time);
        if (p < slotStart || p > slotEnd) return false;
        return moments.every((m) => Math.abs(m.progress - p) >= minSeparation);
      });

      const pool =
        inSlot.length > 0
          ? inSlot
          : notedCandidates.filter((e) => {
              if (chosenIds.has(e.id)) return false;
              const p = toProgress(e.time);
              return moments.every((m) => Math.abs(m.progress - p) >= minSeparation * 0.7);
            });

      if (pool.length === 0) continue;

      // Score candidate by note richness, alternating voice balance, and proximity to slot center
      let best = pool[0];
      let bestScore = -Infinity;
      for (const cand of pool) {
        const len = (cand.note || '').trim().length;
        const richness = Math.min(1, len / 42) * 2.2;
        const voiceBonus = cand.who === preferWho ? 1.15 : 0;
        const distPenalty = Math.abs(toProgress(cand.time) - slotCenter) * 1.4;
        const score = richness + voiceBonus - distPenalty;
        if (score > bestScore) {
          bestScore = score;
          best = cand;
        }
      }

      chosenIds.add(best.id);
      preferWho = best.who === 'A' ? 'B' : 'A';
      moments.push({
        starId: best.id,
        entry: best,
        kind: 'message',
        badge: 'note left in the sky',
        progress: toProgress(best.time),
        pauseMs: 1050,
      });
    }
  }

  return moments.sort((a, b) => a.entry.time - b.entry.time);
}


