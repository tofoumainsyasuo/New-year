import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeKeepsake } from './keepsakeCard';

test('summarizeKeepsake prioritizes Yuki favorite-stamped frame and recent midnight wishes', () => {
  const summary = summarizeKeepsake({
    nameA: 'Inno',
    nameB: 'Yuki',
    footerSignature: 'by your favorite spouse, inno',
    totalStars: 332,
    countA: 211,
    countB: 121,
    totalReasons: 24,
    firstStar2027: { who: 'B', note: 'Here is to 2027 together', time: Date.now() },
    wishes: [
      { id: 'w1', who: 'B', text: 'Late night ramen in Tokyo', createdAt: 100 },
      { id: 'w2', who: 'A', text: 'Watch the first sunrise', createdAt: 200 },
    ],
    bucketList: [
      { id: 'seed-1', text: 'Default item', addedBy: 'A', done: false, createdAt: 10, isDefault: true },
      { id: 'custom-1', text: 'Stargaze in autumn', addedBy: 'B', done: false, createdAt: 300, isDefault: false },
    ],
    highlights: [
      { id: 'p1', imagePath: '/a.jpg', date: 'Mar 2026', location: 'Harbor Walk', caption: 'c1' },
      { id: 'p2', imagePath: '/b.jpg', date: 'Oct 2026', location: 'Kyoto Lanterns', caption: 'c2' },
    ],
    photoReactions: {
      p2: {
        stamps: { favorite: true, core: true },
        notes: [{ id: 'n1', who: 'B', text: 'Still my favorite night', createdAt: 500 }],
      },
    },
    coreMemoryTitle: 'Fallback Memory',
  });

  assert.equal(summary.favoriteFrameLabel, 'Kyoto Lanterns (Oct 2026)');
  assert.equal(summary.firstStarBy, 'Yuki');
  assert.equal(summary.firstStarText, 'Here is to 2027 together');
  assert.equal(summary.reactionCount, 3);
  assert.equal(summary.featuredWishes.length, 2);
  assert.equal(summary.featuredWishes[1].text, 'Stargaze in autumn');
});

test('summarizeKeepsake falls back cleanly to coreMemoryTitle when no photos are stamped', () => {
  const summary = summarizeKeepsake({
    nameA: 'Inno',
    nameB: 'Yuki',
    footerSignature: 'inno',
    totalStars: 10,
    countA: 5,
    countB: 5,
    totalReasons: 2,
    firstStar2027: null,
    wishes: [],
    bucketList: [],
    highlights: [],
    photoReactions: {},
    coreMemoryTitle: 'Midnight Rooftop',
  });

  assert.equal(summary.favoriteFrameLabel, 'Midnight Rooftop');
  assert.equal(summary.firstStarBy, '');
  assert.equal(summary.featuredWishes.length, 0);
  assert.equal(summary.reactionCount, 0);
});
