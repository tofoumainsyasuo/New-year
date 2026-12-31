import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compute2026Analytics,
  computeActiveTimelineBounds,
  computeCountdown,
  computeHourlySplit,
  computeLongestStreak,
  computePolarFingerprint,
  computeSpotlightMoments,
  computeStars,
  formatHourLabel,
  generateChapterIntroTargets,
  generateConstellation2027,
  getMoonPhase,
  getMoonPhaseInfo,
  getPlantStageFromProgress,
  seededRandom,
} from './skyMath';
import type { StarEntry } from '../types';

test('seededRandom is deterministic and bounded in [0, 1)', () => {
  const first = seededRandom(42);
  const second = seededRandom(42);
  assert.equal(first, second);
  assert.ok(first >= 0 && first < 1);
  assert.notEqual(seededRandom(1), seededRandom(2));
});

test('getMoonPhase and getMoonPhaseInfo return valid phase bounds and illumination', () => {
  const p1 = getMoonPhase(new Date('2026-12-31T23:59:00Z'));
  const p2 = getMoonPhase(new Date('2027-01-15T12:00:00Z'));
  assert.ok(p1 >= 0 && p1 < 1);
  assert.ok(p2 >= 0 && p2 < 1);

  const info = getMoonPhaseInfo(new Date('2026-12-31T23:59:00Z'));
  assert.ok(info.illuminationPct >= 0 && info.illuminationPct <= 100);
  assert.ok(info.name.length > 0);
});

test('computeLongestStreak counts consecutive days across month boundaries', () => {
  const entries: StarEntry[] = [
    { id: '1', who: 'A', time: new Date(2026, 2, 30, 10, 0).getTime() },
    { id: '2', who: 'B', time: new Date(2026, 2, 31, 22, 0).getTime() },
    { id: '3', who: 'A', time: new Date(2026, 3, 1, 9, 0).getTime() },
    { id: '4', who: 'B', time: new Date(2026, 3, 1, 20, 0).getTime() },
    { id: '5', who: 'A', time: new Date(2026, 3, 2, 14, 0).getTime() },
    { id: '6', who: 'B', time: new Date(2026, 3, 5, 11, 0).getTime() },
  ];
  assert.equal(computeLongestStreak(entries), 4);
  assert.equal(computeLongestStreak([]), 0);
});

test('getPlantStageFromProgress advances through stages 0 to 4', () => {
  assert.equal(getPlantStageFromProgress(0, 6), 0);
  assert.equal(getPlantStageFromProgress(1, 6), 1);
  assert.equal(getPlantStageFromProgress(3, 6), 2);
  assert.equal(getPlantStageFromProgress(5, 6), 3);
  assert.equal(getPlantStageFromProgress(6, 6), 4);
  assert.equal(getPlantStageFromProgress(0, 0), 0);
});

test('compute2026Analytics aggregates stars, peak hour, busiest month, 12-month counts, milestones, reasons, and garden', () => {
  const entries: StarEntry[] = [
    { id: 'a', who: 'A', time: new Date(2026, 1, 14, 23, 15).getTime(), milestoneLabel: 'Anniversary' },
    { id: 'b', who: 'B', time: new Date(2026, 1, 15, 23, 45).getTime(), note: 'Thinking of you' },
    { id: 'c', who: 'A', time: new Date(2026, 1, 16, 9, 10).getTime() },
    { id: 'd', who: 'B', time: new Date(2026, 7, 4, 23, 5).getTime(), countLabel: '10th star' },
  ];

  const stats = compute2026Analytics({
    entries,
    reasons: [
      { id: 'r1', author: 'A', text: 'Reason one', time: new Date(2026, 3, 10).getTime() },
      { id: 'r2', author: 'B', text: 'Reason two', time: new Date(2026, 5, 20).getTime() },
    ],
    habits: {
      A: { h1: { text: 'Drink water', addedBy: 'A', time: 1, type: 'counter', target: 8, unit: 'glasses' } },
      B: { h2: { text: 'Stretch', addedBy: 'B', time: 2, type: 'check' } },
    },
    checkins: {
      A: { h1: { '2026-4-1': 8, '2026-4-2': 8, '2026-4-3': 9 } },
      B: { h2: { '2026-4-1': true } },
    },
    cheers: {
      A: { h1: { '2026-4-1': { from: 'B', time: 10 }, '2026-4-2': { from: 'B', time: 20 } } },
      B: {},
    },
  });

  assert.equal(stats.totalStars, 4);
  assert.equal(stats.countA, 2);
  assert.equal(stats.countB, 2);
  assert.equal(stats.pctA, 50);
  assert.equal(stats.peakHour, 23);
  assert.equal(stats.peakHourLabel, '11:00 PM');
  assert.equal(stats.busiestMonthLabel, 'February');
  assert.equal(stats.busiestMonthCount, 3);
  assert.equal(stats.monthCounts.length, 12);
  assert.equal(stats.monthCounts[1], 3);
  assert.equal(stats.monthCounts[7], 1);
  assert.equal(stats.longestStreak, 3);
  assert.equal(stats.milestoneStars.length, 2);
  assert.equal(stats.totalReasons, 2);
  assert.equal(stats.totalHabits, 2);
  assert.equal(stats.totalCheers, 2);
  assert.equal(stats.topBloomingHabits[0].bestStreak, 3);
  assert.equal(stats.topBloomingHabits[0].stage, 2);
});

test('computeStars marks milestone stars as special with radius 4.6', () => {
  const stars = computeStars(
    [
      { id: '1', who: 'A', time: 1000 },
      { id: '2', who: 'B', time: 2000, milestoneLabel: 'First star of 2027' },
    ],
    1000,
    800
  );
  assert.equal(stars[0].isSpecial, false);
  assert.equal(stars[1].isSpecial, true);
  assert.equal(stars[1].r, 4.6);
});

test('computeCountdown and formatHourLabel handle boundaries cleanly', () => {
  assert.equal(formatHourLabel(0), '12:00 AM');
  assert.equal(formatHourLabel(12), '12:00 PM');
  assert.equal(formatHourLabel(15), '3:00 PM');

  const before = computeCountdown('2027-01-01T00:00:00Z', new Date('2026-12-31T22:30:15Z').getTime());
  assert.equal(before.isUnlocked, false);
  assert.equal(before.formattedHHMMSS, '01:29:45');

  const after = computeCountdown('2027-01-01T00:00:00Z', new Date('2027-01-01T00:00:01Z').getTime());
  assert.equal(after.isUnlocked, true);
  assert.equal(after.formattedHHMMSS, '00:00:00');
});

test('generateConstellation2027 maps all stars into 3-tier star-atlas roles within viewport bounds', () => {
  const result = generateConstellation2027(332, 1280, 720);
  assert.equal(result.points.length, 332);
  assert.ok(result.edges.length > 20);
  assert.ok(result.trussEdges.length > 10);
  assert.ok(result.haloEdges.length > 5);
  const anchors = result.points.filter((p) => p.role === 'anchor');
  const ribbon = result.points.filter((p) => p.role === 'ribbon');
  const halo = result.points.filter((p) => p.role === 'halo');
  assert.ok(anchors.length >= 30);
  assert.ok(ribbon.length > 120);
  assert.ok(halo.length > 80);
  assert.equal(anchors.filter((p) => Boolean(p.bayerLabel)).length, 4);
  for (const pt of result.points) {
    assert.ok(pt.x >= 0 && pt.x <= 1280);
    assert.ok(pt.y >= 0 && pt.y <= 720);
    assert.ok(pt.digitIndex >= 0 && pt.digitIndex <= 3);
  }
  for (const [a, b] of [...result.edges, ...result.trussEdges, ...result.haloEdges]) {
    assert.ok(a >= 0 && a < 332);
    assert.ok(b >= 0 && b < 332);
  }
  assert.equal(result.bounds.digitCenters.length, 4);
  assert.deepEqual(
    result.bounds.digitCenters.map((d) => d.digit),
    ['2', '0', '2', '7']
  );
  assert.deepEqual(
    result.bounds.digitCenters.map((d) => d.chapter),
    ['wrapped', 'highlights', 'bucketlist', 'letter']
  );
});

test('generateChapterIntroTargets sculpts bounded numeral & motif targets for every chapter', () => {
  const chapters = ['wrapped', 'highlights', 'bucketlist', 'letter', 'hub'] as const;
  for (const chapter of chapters) {
    const res = generateChapterIntroTargets(chapter, 120, 1280, 720);
    assert.equal(res.chapter, chapter);
    assert.equal(res.points.length, 120);
    const active = res.points.filter((p) => p.participates);
    assert.ok(active.length >= 40, `Expected >=40 participating stars for ${chapter}`);
    assert.ok(res.glyphEdges.length >= 6, `Expected glyphEdges for ${chapter}`);
    assert.ok(res.motifEdges.length >= 3, `Expected motifEdges for ${chapter}`);
    for (const pt of active) {
      assert.ok(pt.glyphX >= 0 && pt.glyphX <= 1280);
      assert.ok(pt.glyphY >= 0 && pt.glyphY <= 720);
      assert.ok(pt.motifX >= 0 && pt.motifX <= 1280);
      assert.ok(pt.motifY >= 0 && pt.motifY <= 720);
    }
    for (const [a, b] of [...res.glyphEdges, ...res.motifEdges]) {
      assert.ok(a >= 0 && a < 120);
      assert.ok(b >= 0 && b < 120);
    }
  }
});

test('computePolarFingerprint and computeHourlySplit preserve exact entry counts and sample notes', () => {
  const entries: StarEntry[] = [
    { id: 's1', who: 'A', time: new Date(2026, 0, 1, 0, 30).getTime() },
    { id: 's2', who: 'B', time: new Date(2026, 6, 15, 22, 15).getTime(), note: 'Late night call' },
    { id: 's3', who: 'A', time: new Date(2026, 6, 16, 22, 40).getTime() },
  ];

  const polar = computePolarFingerprint(entries);
  assert.equal(polar.length, 3);
  for (const p of polar) {
    assert.ok(p.radius >= 0.2 && p.radius <= 0.95);
    assert.ok(Math.hypot(p.x, p.y) <= 1);
  }

  const hourly = computeHourlySplit(entries);
  assert.equal(hourly.length, 24);
  assert.equal(hourly[0].countA, 1);
  assert.equal(hourly[22].countA, 1);
  assert.equal(hourly[22].countB, 1);
  assert.equal(hourly[22].total, 2);
  assert.equal(hourly[22].sampleStar?.note, 'Late night call');
});

test('computeActiveTimelineBounds starts in the first active month and excludes empty earlier months', () => {
  const entries: StarEntry[] = [
    { id: 'a1', who: 'A', time: new Date(2026, 7, 14, 21, 0).getTime() }, // Aug 14
    { id: 'a2', who: 'B', time: new Date(2026, 9, 3, 22, 0).getTime() },  // Oct 3
    { id: 'a3', who: 'A', time: new Date(2026, 11, 20, 23, 0).getTime() }, // Dec 20
  ];

  const bounds = computeActiveTimelineBounds(entries);
  assert.deepEqual(
    bounds.months.map((m) => m.label),
    ['AUG', 'SEP', 'OCT', 'NOV', 'DEC']
  );
  assert.ok(bounds.minTs >= new Date(2026, 7, 1).getTime());
  assert.ok(bounds.minTs <= entries[0].time);
  assert.ok(bounds.maxTs >= entries[2].time);
});

test('computeSpotlightMoments includes milestones and curated Inno/Yuki message stars in chronological order', () => {
  const base = new Date(2026, 7, 10, 22, 0).getTime();
  const day = 86400000;
  const entries: StarEntry[] = [
    { id: 's1', who: 'A', time: base, note: 'First night under our sky' },
    { id: 's2', who: 'B', time: base + 12 * day, note: 'Thinking of you after class today' },
    { id: 's3', who: 'A', time: base + 25 * day, note: 'Plain quiet evening' },
    { id: 's4', who: 'A', time: base + 40 * day, milestoneLabel: '50th star', note: 'Halfway to 100!' },
    { id: 's5', who: 'B', time: base + 65 * day, note: 'Could not sleep so I lit a star for you' },
    { id: 's6', who: 'A', time: base + 90 * day, countLabel: '100th star' },
  ];

  const bounds = computeActiveTimelineBounds(entries);
  const spotlights = computeSpotlightMoments(entries, bounds.minTs, bounds.maxTs, 4);

  assert.ok(spotlights.some((m) => m.starId === 's1' && m.kind === 'milestone'));
  assert.ok(spotlights.some((m) => m.starId === 's4' && m.kind === 'milestone'));
  assert.ok(spotlights.some((m) => m.starId === 's6' && m.kind === 'milestone'));
  assert.ok(spotlights.some((m) => m.kind === 'message' && m.entry.who === 'B'));
  for (let i = 1; i < spotlights.length; i++) {
    assert.ok(spotlights[i].entry.time >= spotlights[i - 1].entry.time);
    assert.ok(spotlights[i].progress >= 0 && spotlights[i].progress <= 1);
  }
});

