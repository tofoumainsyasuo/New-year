export type Identity = 'A' | 'B';

export type ChapterId = 'hub' | 'wrapped' | 'highlights' | 'bucketlist' | 'letter';

export type OpeningStage = 'countdown' | 'portal' | 'intro' | 'open';

export interface StarEntry {
  id: string;
  who: Identity;
  time: number;
  note?: string;
  milestoneLabel?: string;
  milestoneId?: string;
  countLabel?: string;
}

export interface ReasonEntry {
  id: string;
  author: Identity;
  text: string;
  time: number;
}

export interface HabitItem {
  id: string;
  owner: Identity;
  text: string;
  addedBy: Identity;
  time: number;
  type: 'check' | 'counter';
  target?: number;
  unit?: string;
}

export interface CheerEntry {
  from: Identity;
  time: number;
}

export interface MilestoneItem {
  id: string;
  type: 'annual' | 'monthly';
  month?: number;
  day: number;
  label: string;
}

export interface BucketItem {
  id: string;
  text: string;
  addedBy: Identity;
  done: boolean;
  doneAt?: number;
  createdAt: number;
  isDefault?: boolean;
}

export interface FirstStar2027 {
  who: Identity;
  note: string;
  time: number;
}

export interface WishEntry {
  id: string;
  who: Identity;
  text: string;
  createdAt: number;
}

export type PhotoStampId = 'favorite' | 'core' | 'miss';

export interface PhotoNote {
  id: string;
  who: Identity;
  text: string;
  createdAt: number;
}

export interface PhotoReaction {
  stamps: Partial<Record<PhotoStampId, boolean>>;
  notes: PhotoNote[];
}

export interface PresenceMember {
  online: boolean;
  stage: OpeningStage;
  chapter: ChapterId;
  holdingPortal?: boolean;
  updatedAt: number;
}

export interface PresenceState {
  A: PresenceMember | null;
  B: PresenceMember | null;
}

export interface SkySignal {
  id: string;
  from: Identity;
  xPct: number;
  yPct: number;
  time: number;
}

export interface OurSkyData {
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
  milestones: MilestoneItem[];
  bucketList: BucketItem[];
  firstStar2027: FirstStar2027 | null;
  wishes: WishEntry[];
  photoReactions: Record<string, PhotoReaction>;
  presence: PresenceState;
  lastSkySignal: SkySignal | null;
  source: 'live' | 'fallback';
  loaded: boolean;
}

export interface SoundtrackEntry {
  title: string;
  artist: string;
  coverPath: string;
  note: string;
}

export interface HighlightPhoto {
  id: string;
  imagePath: string;
  date: string;
  location: string;
  caption: string;
}

export interface CapsuleConfig {
  couple: {
    nameA: string;
    nameB: string;
    footerSignature: string;
  };
  /** ISO date-time string when the 2027 portal unlocks automatically */
  unlockDate: string;
  /** Set true to skip the countdown immediately and go straight to the ignition portal */
  bypassCountdownForPreview: boolean;
  firebase: {
    apiKey: string;
    authDomain: string;
    databaseURL: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
    /** When true, lighting the first 2027 star also writes a real star into the main OurSky `entries` node */
    alsoPushToMainSky: boolean;
  };
  introNote: {
    eyebrow: string;
    heading: string;
    paragraphs: string[];
    ctaLabel: string;
  };
  wrapped: {
    timeTogether: {
      value: string;
      caption: string;
    };
    coreMemory: {
      title: string;
      date: string;
      detail: string;
    };
    phraseOfTheYear: {
      phrase: string;
      context: string;
    };
    comfortShow: {
      title: string;
      note: string;
    };
    topSoundtrack: SoundtrackEntry[];
  };
  highlights: HighlightPhoto[];
  bucketList: Array<{
    text: string;
    addedBy: Identity;
  }>;
  music: {
    title: string;
    artist: string;
    sideLabel: string;
    mp3Path: string;
    fallbackDurationSec: number;
  };
  letter: {
    eyebrow: string;
    salutation: string;
    paragraphs: string[];
    closing: string;
    signature: string;
    secretPS: string;
  };
}
