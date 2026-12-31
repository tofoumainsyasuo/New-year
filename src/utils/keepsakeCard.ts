import type {
  BucketItem,
  FirstStar2027,
  HighlightPhoto,
  PhotoReaction,
  WishEntry,
} from '../types';
import { generateConstellation2027, getMoonPhaseInfo, seededRandom } from './skyMath';

export interface KeepsakeInput {
  nameA: string;
  nameB: string;
  footerSignature: string;
  totalStars: number;
  countA: number;
  countB: number;
  totalReasons: number;
  firstStar2027: FirstStar2027 | null;
  wishes: WishEntry[];
  bucketList: BucketItem[];
  highlights: HighlightPhoto[];
  photoReactions: Record<string, PhotoReaction>;
  coreMemoryTitle: string;
}

export interface KeepsakeSummary {
  favoriteFrameLabel: string;
  featuredWishes: Array<{ author: string; text: string }>;
  firstStarText: string;
  firstStarBy: string;
  reactionCount: number;
}

export function summarizeKeepsake(input: KeepsakeInput): KeepsakeSummary {
  const nameFor = (who: 'A' | 'B') => (who === 'B' ? input.nameB : input.nameA);

  let favoritePhoto: HighlightPhoto | null = null;
  let reactionCount = 0;

  for (const photo of input.highlights) {
    const r = input.photoReactions[photo.id];
    if (!r) continue;
    const stampCount = Object.values(r.stamps || {}).filter(Boolean).length;
    const noteCount = (r.notes || []).length;
    reactionCount += stampCount + noteCount;
    if (r.stamps?.favorite && !favoritePhoto) {
      favoritePhoto = photo;
    }
  }
  if (!favoritePhoto) {
    for (const photo of input.highlights) {
      const r = input.photoReactions[photo.id];
      if (r && (Object.values(r.stamps || {}).some(Boolean) || (r.notes || []).length > 0)) {
        favoritePhoto = photo;
        break;
      }
    }
  }

  const favoriteFrameLabel = favoritePhoto
    ? `${favoritePhoto.location} (${favoritePhoto.date})`
    : input.coreMemoryTitle;

  const customBucketWishes = input.bucketList
    .filter((b) => !b.isDefault)
    .map((b) => ({ author: nameFor(b.addedBy), text: b.text }));

  const midnightWishes = input.wishes.map((w) => ({
    author: nameFor(w.who),
    text: w.text,
  }));

  const featuredWishes = [...midnightWishes, ...customBucketWishes].slice(-2);

  return {
    favoriteFrameLabel,
    featuredWishes,
    firstStarText: input.firstStar2027?.note?.trim() || '',
    firstStarBy: input.firstStar2027 ? nameFor(input.firstStar2027.who) : '',
    reactionCount,
  };
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  lines.forEach((line, idx) => {
    const clipped =
      idx === maxLines - 1 && words.join(' ').length > lines.join(' ').length + 2
        ? `${line.slice(0, Math.max(0, line.length - 1))}…`
        : line;
    ctx.fillText(clipped, x, y + idx * lineHeight);
  });

  return y + lines.length * lineHeight;
}

/**
 * Renders a crisp 1080x1520 phone-ready "Jan 1, 2027" keepsake postcard PNG
 * capturing the couple's 2026 sky, tonight's first 2027 star, favorite frame, and sealed wishes.
 */
export function downloadKeepsakePostcard(input: KeepsakeInput): boolean {
  if (typeof document === 'undefined') return false;
  const W = 1080;
  const H = 1520;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const summary = summarizeKeepsake(input);
  const moon = getMoonPhaseInfo(new Date(2027, 0, 1, 0, 0, 0));

  // 1. Deep nocturnal obsidian canvas + dual gold/rose nebula wash
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#070512');
  bg.addColorStop(0.45, '#100c24');
  bg.addColorStop(1, '#05040d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const nebA = ctx.createRadialGradient(W * 0.2, H * 0.22, 10, W * 0.2, H * 0.22, W * 0.56);
  nebA.addColorStop(0, 'rgba(240,193,105,0.16)');
  nebA.addColorStop(0.55, 'rgba(240,193,105,0.04)');
  nebA.addColorStop(1, 'rgba(240,193,105,0)');
  ctx.fillStyle = nebA;
  ctx.fillRect(0, 0, W, H);

  const nebB = ctx.createRadialGradient(W * 0.82, H * 0.72, 10, W * 0.82, H * 0.72, W * 0.58);
  nebB.addColorStop(0, 'rgba(221,130,145,0.16)');
  nebB.addColorStop(0.55, 'rgba(221,130,145,0.04)');
  nebB.addColorStop(1, 'rgba(221,130,145,0)');
  ctx.fillStyle = nebB;
  ctx.fillRect(0, 0, W, H);

  // 2. Ambient background stardust
  for (let i = 0; i < 160; i++) {
    const sx = seededRandom(i * 19 + 3) * W;
    const sy = seededRandom(i * 31 + 7) * H;
    const sr = 0.6 + seededRandom(i * 43 + 11) * 1.45;
    const alpha = 0.14 + seededRandom(i * 59 + 5) * 0.45;
    const isGold = seededRandom(i * 13) > 0.45;
    ctx.fillStyle = isGold
      ? `rgba(240,193,105,${alpha.toFixed(2)})`
      : `rgba(245,242,251,${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Double architectural astronomical frame border
  ctx.strokeStyle = 'rgba(245,242,251,0.16)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(44, 44, W - 88, H - 88);

  ctx.strokeStyle = 'rgba(240,193,105,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(58, 58, W - 116, H - 116);

  // Corner ticks
  ctx.strokeStyle = 'rgba(240,193,105,0.65)';
  ctx.lineWidth = 1.5;
  const corners = [
    [44, 44, 1, 1],
    [W - 44, 44, -1, 1],
    [44, H - 44, 1, -1],
    [W - 44, H - 44, -1, -1],
  ];
  corners.forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * 24);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * 24, cy);
    ctx.stroke();
  });

  // 4. Header + Moon Phase Disc
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(240,193,105,0.88)';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.fillText('OUR SKY  ·  JANUARY 1, 2027  ·  12:00 AM', W / 2, 132);

  // Miniature lunar disc
  const moonX = W / 2;
  const moonY = 204;
  const moonR = 26;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 2.6);
  moonGlow.addColorStop(0, 'rgba(245,242,251,0.22)');
  moonGlow.addColorStop(1, 'rgba(245,242,251,0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 2.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ece6f9';
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.clip();
  const mag = moonR * (1 - Math.cos(moon.phase * 2 * Math.PI));
  const side = moon.phase < 0.5 ? -1 : 1;
  ctx.fillStyle = 'rgba(9,7,22,0.94)';
  ctx.beginPath();
  ctx.arc(moonX + side * mag, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#f5f2fb';
  ctx.font = 'italic 500 66px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(`${input.nameA} & ${input.nameB}`, W / 2, 310);

  ctx.fillStyle = 'rgba(245,242,251,0.52)';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(`${moon.name.toUpperCase()}  ·  ${moon.illuminationPct}% ILLUMINATED`, W / 2, 354);

  // 5. Calligraphic 2027 Constellation Showcase Window
  const skyBoxY = 400;
  const skyBoxH = 340;
  const constellation = generateConstellation2027(Math.max(120, Math.min(340, input.totalStars || 180)), W - 180, skyBoxH);

  ctx.save();
  ctx.translate(90, skyBoxY);

  // Subtle observatory meridian circle behind 2027
  ctx.strokeStyle = 'rgba(245,242,251,0.08)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc((W - 180) / 2, skyBoxH / 2, 148, 0, Math.PI * 2);
  ctx.stroke();

  // Smooth calligraphic bezier paths
  constellation.digitPaths.forEach((dp, dIdx) => {
    if (dp.pts.length < 2) return;
    const isGold = dIdx % 2 === 0;
    ctx.strokeStyle = isGold ? 'rgba(240,193,105,0.68)' : 'rgba(221,130,145,0.68)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(dp.pts[0][0], dp.pts[0][1]);
    for (let i = 1; i < dp.pts.length; i++) {
      ctx.lineTo(dp.pts[i][0], dp.pts[i][1]);
    }
    if (dp.closed) ctx.closePath();
    ctx.stroke();
  });

  // Jewel star nodes
  for (let i = 0; i < constellation.points.length; i++) {
    const pt = constellation.points[i];
    const isGold = pt.digitIndex % 2 === 0;
    const r = pt.role === 'anchor' ? 4.2 : pt.role === 'ribbon' ? 2.1 : 1.2;
    ctx.fillStyle = pt.role === 'anchor' ? '#fffdf8' : isGold ? '#f0c169' : '#dd8291';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 6. 2026 Year-in-Stars Metrics Divider Strip
  const statsY = 795;
  ctx.strokeStyle = 'rgba(245,242,251,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(110, statsY - 36);
  ctx.lineTo(W - 110, statsY - 36);
  ctx.moveTo(110, statsY + 72);
  ctx.lineTo(W - 110, statsY + 72);
  ctx.stroke();

  const statCols = [
    { label: '2026 STARS', value: String(input.totalStars), color: '#f5f2fb' },
    { label: input.nameA.toUpperCase(), value: String(input.countA), color: '#f0c169' },
    { label: input.nameB.toUpperCase(), value: String(input.countB), color: '#dd8291' },
    { label: 'REASONS KEPT', value: String(input.totalReasons), color: '#f5f2fb' },
  ];

  statCols.forEach((col, i) => {
    const cx = 140 + ((W - 280) / 3) * i;
    ctx.fillStyle = col.color;
    ctx.font = '600 40px "JetBrains Mono", monospace';
    ctx.fillText(col.value, cx, statsY + 18);

    ctx.fillStyle = 'rgba(245,242,251,0.48)';
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText(col.label, cx, statsY + 46);
  });

  // 7. Midnight Highlights: First 2027 Star, Favorite Frame & Sealed Wishes
  let cursorY = 935;

  // Favorite highlight / core memory
  ctx.fillStyle = 'rgba(221,130,145,0.85)';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText('KEPT FRAME FROM 2026', W / 2, cursorY);
  cursorY += 42;

  ctx.fillStyle = '#f5f2fb';
  ctx.font = 'italic 500 34px "Cormorant Garamond", Georgia, serif';
  cursorY = drawWrappedText(ctx, summary.favoriteFrameLabel, W / 2, cursorY, W - 220, 42, 2);
  cursorY += 36;

  // First 2027 star
  ctx.fillStyle = 'rgba(240,193,105,0.88)';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText(
    summary.firstStarBy
      ? `FIRST STAR OF 2027  ·  LIT BY ${summary.firstStarBy.toUpperCase()}`
      : 'FIRST STAR OF 2027',
    W / 2,
    cursorY
  );
  cursorY += 42;

  ctx.fillStyle = 'rgba(245,242,251,0.92)';
  ctx.font = 'italic 500 32px "Cormorant Garamond", Georgia, serif';
  const starLine = summary.firstStarText
    ? `“${summary.firstStarText}”`
    : '“Here is to every midnight sky still ahead of us.”';
  cursorY = drawWrappedText(ctx, starLine, W / 2, cursorY, W - 220, 42, 2);
  cursorY += 34;

  // Sealed 2027 wishes
  if (summary.featuredWishes.length > 0) {
    ctx.fillStyle = 'rgba(221,130,145,0.85)';
    ctx.font = '500 17px "JetBrains Mono", monospace';
    ctx.fillText('WISHES SEALED TONIGHT', W / 2, cursorY);
    cursorY += 40;

    summary.featuredWishes.forEach((w) => {
      ctx.fillStyle = 'rgba(245,242,251,0.88)';
      ctx.font = 'italic 500 28px "Cormorant Garamond", Georgia, serif';
      cursorY = drawWrappedText(
        ctx,
        `✦ ${w.author}: “${w.text}”`,
        W / 2,
        cursorY,
        W - 220,
        36,
        2
      );
      cursorY += 12;
    });
  }

  // 8. Footer Signature
  ctx.fillStyle = 'rgba(240,193,105,0.75)';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText('✦', W / 2, H - 156);

  ctx.fillStyle = 'rgba(245,242,251,0.68)';
  ctx.font = 'italic 500 28px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(input.footerSignature, W / 2, H - 114);

  ctx.fillStyle = 'rgba(245,242,251,0.34)';
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText('MIDNIGHT CAPSULE KEEPSAKE  ·  2026 → 2027', W / 2, H - 82);

  try {
    const link = document.createElement('a');
    link.download = 'our-sky-2027-keepsake.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
    return true;
  } catch {
    return false;
  }
}
