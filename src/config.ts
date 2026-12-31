import type { CapsuleConfig } from './types';

/**
 * ============================================================================
 * OUR SKY — 2027 NEW YEAR'S CAPSULE CONFIGURATION
 * ============================================================================
 * Edit every customizable date, caption, photo path, album cover, MP3 path,
 * bucket list seed item, and letter paragraph right here.
 *
 * Media paths resolve from `/public/` (e.g. place files in `public/assets/...`
 * or `assets/...` when deployed statically). Missing files render intentional
 * styled fallbacks automatically—never broken icons.
 */
export const CONFIG: CapsuleConfig = {
  couple: {
    nameA: 'Inno',
    nameB: 'Yuki',
    footerSignature: 'by your favorite spouse, inno',
  },

  // Midnight local time on Jan 1, 2027.
  unlockDate: '2027-01-01T00:00:00',

  // Set to true if you want to skip straight past the countdown screen.
  bypassCountdownForPreview: false,

  firebase: {
    apiKey: 'AIzaSyDo6kwf9QtiLXCelZDSy_a6ktv6mTC6fa4',
    authDomain: 'oursky-1b847.firebaseapp.com',
    databaseURL: 'https://oursky-1b847-default-rtdb.firebaseio.com',
    projectId: 'oursky-1b847',
    storageBucket: 'oursky-1b847.firebasestorage.app',
    messagingSenderId: '1029333881661',
    appId: '1:1029333881661:web:0ffef5df392bc984c7ab54',
    // Set to true when ready for midnight so lighting the first 2027 star
    // also pushes a real entry to OurSky's `entries` node with milestoneLabel: "First star of 2027".
    alsoPushToMainSky: false,
  },

  // Unfolds right after igniting the 2027 portal star.
  introNote: {
    eyebrow: 'new year · 2027',
    heading: '[Your welcome heading for 2027]',
    paragraphs: [
      '[Your short opening note paragraph 1 — a quiet welcome into 2027.]',
      '[Your short opening note paragraph 2 — what is tucked inside these four chapters.]',
    ],
    ctaLabel: 'Open the 2027 capsule',
  },

  // Part II of Tile 2 (2026 Wrapped). Part I pulls live from Firebase RTDB.
  wrapped: {
    timeTogether: {
      value: '[X months / Y days]',
      caption: '[Short note about your timeline together]',
    },
    coreMemory: {
      title: '[Core memory title]',
      date: '[Month Day, 2026]',
      detail: '[Two or three sentences describing the moment you both keep coming back to.]',
    },
    phraseOfTheYear: {
      phrase: '[Phrase or word of the year]',
      context: '[Brief note on where it started or why it stuck.]',
    },
    comfortShow: {
      title: '[Comfort show or film title]',
      note: '[Short note on how you watched it together.]',
    },
    // Drop square cover images at public/assets/covers/1.jpg, 2.jpg, 3.jpg
    topSoundtrack: [
      {
        title: '[Track 1 title]',
        artist: '[Artist 1]',
        coverPath: 'assets/covers/1.jpg',
        note: '[Short note for track 1]',
      },
      {
        title: '[Track 2 title]',
        artist: '[Artist 2]',
        coverPath: 'assets/covers/2.jpg',
        note: '[Short note for track 2]',
      },
      {
        title: '[Track 3 title]',
        artist: '[Artist 3]',
        coverPath: 'assets/covers/3.jpg',
        note: '[Short note for track 3]',
      },
    ],
  },

  // Tile 0 (Highlights Polaroid Deck). Drop photos at public/assets/photos/1.jpg .. 6.jpg
  highlights: [
    {
      id: 'photo-1',
      imagePath: 'assets/photos/1.jpg',
      date: '[Month 2026]',
      location: '[Location 1]',
      caption: '[Short caption or backstory for photo 1.]',
    },
    {
      id: 'photo-2',
      imagePath: 'assets/photos/2.jpg',
      date: '[Month 2026]',
      location: '[Location 2]',
      caption: '[Short caption or backstory for photo 2.]',
    },
    {
      id: 'photo-3',
      imagePath: 'assets/photos/3.jpg',
      date: '[Month 2026]',
      location: '[Location 3]',
      caption: '[Short caption or backstory for photo 3.]',
    },
    {
      id: 'photo-4',
      imagePath: 'assets/photos/4.jpg',
      date: '[Month 2026]',
      location: '[Location 4]',
      caption: '[Short caption or backstory for photo 4.]',
    },
    {
      id: 'photo-5',
      imagePath: 'assets/photos/5.jpg',
      date: '[Month 2026]',
      location: '[Location 5]',
      caption: '[Short caption or backstory for photo 5.]',
    },
    {
      id: 'photo-6',
      imagePath: 'assets/photos/6.jpg',
      date: '[Month 2026]',
      location: '[Location 6]',
      caption: '[Short caption or backstory for photo 6.]',
    },
  ],

  // Tile 2 (Shared 2027 Bucket List). Seeded on first run if capsule2027/bucketList is empty.
  bucketList: [
    { text: '[Bucket list item 1]', addedBy: 'A' },
    { text: '[Bucket list item 2]', addedBy: 'B' },
    { text: '[Bucket list item 3]', addedBy: 'A' },
    { text: '[Bucket list item 4]', addedBy: 'B' },
    { text: '[Bucket list item 5]', addedBy: 'A' },
    { text: '[Bucket list item 6]', addedBy: 'B' },
  ],

  // Tile 7 (Vinyl Turntable). Drop your local MP3 at public/assets/audio/song.mp3
  music: {
    title: '[Song title for 2027]',
    artist: '[Artist name]',
    sideLabel: 'SIDE A · 2027',
    mp3Path: 'assets/audio/song.mp3',
    fallbackDurationSec: 222,
  },

  // Tile 7 (Origami-Unfolding Letter)
  letter: {
    eyebrow: 'for the start of 2027',
    salutation: '[Dear Yuki,]',
    paragraphs: [
      '[Your letter paragraph 1 — looking back at what 2026 felt like together.]',
      '[Your letter paragraph 2 — the small rituals and quiet days that mattered most.]',
      '[Your letter paragraph 3 — what you are looking forward to in 2027.]',
    ],
    closing: '[Always,]',
    signature: 'Inno',
    // Revealed when tapping the hidden faint ✦ beneath the signature
    secretPS: '[Your secret P.S. note hidden under the little star.]',
  },
};

export function nameFor(who: 'A' | 'B'): string {
  return who === 'A' ? CONFIG.couple.nameA : CONFIG.couple.nameB;
}

export function otherOf(who: 'A' | 'B'): 'A' | 'B' {
  return who === 'A' ? 'B' : 'A';
}
