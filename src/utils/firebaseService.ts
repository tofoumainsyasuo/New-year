import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  onValue,
  onDisconnect,
  push,
  set,
  remove,
  update,
  type Database,
} from 'firebase/database';
import { CONFIG } from '../config';
import type {
  BucketItem,
  ChapterId,
  CheerEntry,
  FirstStar2027,
  HabitItem,
  Identity,
  MilestoneItem,
  OpeningStage,
  OurSkyData,
  PhotoNote,
  PhotoReaction,
  PhotoStampId,
  PresenceMember,
  PresenceState,
  ReasonEntry,
  SkySignal,
  StarEntry,
  WishEntry,
} from '../types';
import { seededRandom } from './skyMath';

const LOCAL_BUCKET_KEY = 'oursky_capsule2027_bucketlist';
const LOCAL_FIRST_STAR_KEY = 'oursky_capsule2027_firstStar2027';
const LOCAL_WISHES_KEY = 'oursky_capsule2027_wishes';
const LOCAL_PHOTO_REACTIONS_KEY = 'oursky_capsule2027_photoReactions';

let appInstance: FirebaseApp | null = null;
let dbInstance: Database | null = null;

function getDb(): Database | null {
  try {
    if (!appInstance) {
      const existing = getApps();
      appInstance = existing.length > 0 ? existing[0] : initializeApp(CONFIG.firebase);
    }
    if (!dbInstance && appInstance) {
      dbInstance = getDatabase(appInstance);
    }
    return dbInstance;
  } catch {
    return null;
  }
}

/** Deterministic realistic 2026 fallback archive used only if Firebase is unreachable or empty */
export function buildFallback2026Data(): Omit<
  OurSkyData,
  | 'bucketList'
  | 'firstStar2027'
  | 'wishes'
  | 'photoReactions'
  | 'presence'
  | 'lastSkySignal'
  | 'source'
  | 'loaded'
> {
  const entries: StarEntry[] = [];
  const startMs = new Date(2026, 0, 2, 21, 15).getTime();
  const endMs = new Date(2026, 11, 30, 23, 40).getTime();
  const total = 84;

  const sampleMilestones: Record<number, string> = {
    0: 'First star of 2026',
    12: 'Monthly milestone',
    41: 'Our anniversary',
    72: 'Autumn milestone',
  };
  const sampleCounts: Record<number, string> = {
    9: '10th star',
    24: '25th star',
    49: '50th star',
  };
  const sampleNotes: Record<number, string> = {
    0: '[First 2026 star note]',
    18: '[Late-night star note]',
    41: '[Milestone star note]',
    64: '[Quiet evening note]',
    83: '[Final 2026 star note]',
  };

  // Include a clean 14-day consecutive streak in October 2026
  for (let i = 0; i < total; i++) {
    const who: Identity = seededRandom(i * 7 + 3) > 0.48 ? 'A' : 'B';
    let time: number;
    if (i >= 54 && i < 68) {
      const dayOffset = i - 54;
      const hour = i % 3 === 0 ? 23 : 22;
      const minute = Math.floor(seededRandom(i * 11) * 55);
      time = new Date(2026, 9, 6 + dayOffset, hour, minute).getTime();
    } else {
      const frac = i / (total - 1);
      const jitter = (seededRandom(i * 5 + 9) - 0.5) * 4 * 86400000;
      const base = new Date(Math.max(startMs, Math.min(endMs, startMs + frac * (endMs - startMs) + jitter)));
      // Favor late-night hours around 11 PM - 1 AM realistically
      const rHour = seededRandom(i * 13 + 2);
      const hour = rHour < 0.32 ? 23 : rHour < 0.52 ? 0 : rHour < 0.68 ? 22 : Math.floor(rHour * 24);
      base.setHours(hour, Math.floor(seededRandom(i * 17 + 1) * 59), 0, 0);
      time = base.getTime();
    }

    entries.push({
      id: `demo-star-${i + 1}`,
      who,
      time,
      note: sampleNotes[i] || '',
      milestoneLabel: sampleMilestones[i] || '',
      countLabel: sampleCounts[i] || '',
    });
  }
  entries.sort((a, b) => a.time - b.time);

  const reasons: ReasonEntry[] = [
    { id: 'demo-r1', author: 'A', text: '[Sample folded reason from Inno — live reasons load from Firebase]', time: new Date(2026, 2, 14).getTime() },
    { id: 'demo-r2', author: 'B', text: '[Sample folded reason from Yuki — live reasons load from Firebase]', time: new Date(2026, 4, 22).getTime() },
    { id: 'demo-r3', author: 'A', text: '[Another folded reason from 2026]', time: new Date(2026, 7, 9).getTime() },
    { id: 'demo-r4', author: 'B', text: '[One more quiet folded reason from 2026]', time: new Date(2026, 10, 18).getTime() },
  ];

  const habits: OurSkyData['habits'] = {
    A: {
      h1: { text: 'drink water', addedBy: 'A', time: new Date(2026, 1, 1).getTime(), type: 'counter', target: 8, unit: 'glasses' },
      h2: { text: 'stretch before bed', addedBy: 'B', time: new Date(2026, 2, 10).getTime(), type: 'check' },
    },
    B: {
      h3: { text: 'sleep before midnight', addedBy: 'B', time: new Date(2026, 1, 5).getTime(), type: 'check' },
      h4: { text: 'morning walk', addedBy: 'A', time: new Date(2026, 3, 2).getTime(), type: 'check' },
    },
  };

  const makeStreakMap = (days: number, value: boolean | number) => {
    const map: Record<string, boolean | number> = {};
    for (let d = 1; d <= days; d++) {
      map[`2026-10-${d}`] = value;
    }
    return map;
  };

  const checkins: OurSkyData['checkins'] = {
    A: {
      h1: makeStreakMap(16, 8),
      h2: makeStreakMap(9, true),
    },
    B: {
      h3: makeStreakMap(14, true),
      h4: makeStreakMap(5, true),
    },
  };

  const makeCheersMap = (count: number, from: Identity) => {
    const map: Record<string, CheerEntry> = {};
    for (let d = 1; d <= count; d++) {
      map[`2026-10-${d}`] = { from, time: new Date(2026, 9, d, 21, 0).getTime() };
    }
    return map;
  };

  const cheers: OurSkyData['cheers'] = {
    A: { h1: makeCheersMap(11, 'B'), h2: makeCheersMap(6, 'B') },
    B: { h3: makeCheersMap(10, 'A'), h4: makeCheersMap(4, 'A') },
  };

  const milestones: MilestoneItem[] = [
    { id: 'ms-1', type: 'annual', month: 6, day: 15, label: 'Our anniversary' },
  ];

  return { entries, reasons, habits, checkins, cheers, milestones };
}

function buildSeedBucketList(): BucketItem[] {
  const baseTime = Date.now() - 60000;
  return CONFIG.bucketList.map((item, idx) => ({
    id: `seed-${idx + 1}`,
    text: item.text,
    addedBy: item.addedBy,
    done: false,
    createdAt: baseTime + idx * 1000,
    isDefault: true,
  }));
}

function readLocalBucketList(): BucketItem[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_BUCKET_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BucketItem[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const seeded = buildSeedBucketList();
  try {
    window.localStorage.setItem(LOCAL_BUCKET_KEY, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

function writeLocalBucketList(items: BucketItem[]): void {
  try {
    window.localStorage.setItem(LOCAL_BUCKET_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function readLocalFirstStar(): FirstStar2027 | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_FIRST_STAR_KEY);
    return raw ? (JSON.parse(raw) as FirstStar2027) : null;
  } catch {
    return null;
  }
}

function writeLocalFirstStar(star: FirstStar2027): void {
  try {
    window.localStorage.setItem(LOCAL_FIRST_STAR_KEY, JSON.stringify(star));
  } catch {
    // ignore
  }
}

function readLocalWishes(): WishEntry[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_WISHES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WishEntry[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function writeLocalWishes(items: WishEntry[]): void {
  try {
    window.localStorage.setItem(LOCAL_WISHES_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function readLocalPhotoReactions(): Record<string, PhotoReaction> {
  try {
    const raw = window.localStorage.getItem(LOCAL_PHOTO_REACTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, PhotoReaction>;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function writeLocalPhotoReactions(map: Record<string, PhotoReaction>): void {
  try {
    window.localStorage.setItem(LOCAL_PHOTO_REACTIONS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export interface OurSkyActions {
  toggleBucketItem: (item: BucketItem) => Promise<void>;
  addBucketItem: (text: string, addedBy: Identity) => Promise<void>;
  deleteBucketItem: (id: string) => Promise<void>;
  addWish: (text: string, who: Identity) => Promise<void>;
  deleteWish: (id: string) => Promise<void>;
  togglePhotoStamp: (photoId: string, stamp: PhotoStampId) => Promise<void>;
  addPhotoNote: (photoId: string, text: string, who: Identity) => Promise<void>;
  deletePhotoNote: (photoId: string, noteId: string) => Promise<void>;
  updatePresence: (
    who: Identity,
    payload: { stage: OpeningStage; chapter: ChapterId; holdingPortal?: boolean }
  ) => Promise<void>;
  clearPresence: (who: Identity) => Promise<void>;
  sendSkySignal: (from: Identity, xPct?: number, yPct?: number) => Promise<SkySignal>;
  lightFirstStar2027: (
    who: Identity,
    note: string,
    alsoPushToMainSkyOverride?: boolean
  ) => Promise<FirstStar2027>;
}

/**
 * Subscribes live to OurSky Firebase RTDB nodes (read-only on existing data)
 * and capsule2027 read/write nodes, falling back cleanly if offline or empty.
 */
export function subscribeOurSky(
  onUpdate: (data: OurSkyData) => void
): { unsubscribe: () => void; actions: OurSkyActions } {
  const fallbackArchive = buildFallback2026Data();
  const isDemoWriteGuard =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('demo') === '1';

  let state: OurSkyData = {
    ...fallbackArchive,
    bucketList: readLocalBucketList(),
    firstStar2027: readLocalFirstStar(),
    wishes: readLocalWishes(),
    photoReactions: readLocalPhotoReactions(),
    presence: { A: null, B: null },
    lastSkySignal: null,
    source: 'fallback',
    loaded: false,
  };

  let liveEntriesLoaded = false;
  let liveEntriesHasData = false;
  let liveBucketConnected = false;
  let liveWishesConnected = false;
  let livePhotoReactionsConnected = false;
  let seededRemoteBucket = false;
  const disconnectRegistered = new Set<Identity>();
  const unsubs: Array<() => void> = [];

  const emit = () => {
    onUpdate({
      ...state,
      entries: [...state.entries],
      reasons: [...state.reasons],
      bucketList: [...state.bucketList],
      wishes: [...state.wishes],
      photoReactions: { ...state.photoReactions },
      presence: { A: state.presence.A, B: state.presence.B },
      lastSkySignal: state.lastSkySignal ? { ...state.lastSkySignal } : null,
    });
  };

  const db = getDb();

  // Safety timeout: if Firebase doesn't respond quickly (e.g. offline), reveal fallback smoothly
  const fallbackTimer = window.setTimeout(() => {
    if (!state.loaded) {
      state.loaded = true;
      emit();
    }
  }, 2400);

  if (db) {
    try {
      // 1. Existing READ-ONLY: entries
      unsubs.push(
        onValue(
          ref(db, 'entries'),
          (snap) => {
            const val = snap.val() as Record<string, Omit<StarEntry, 'id'>> | null;
            liveEntriesLoaded = true;
            if (val && Object.keys(val).length > 0) {
              liveEntriesHasData = true;
              const list: StarEntry[] = Object.entries(val).map(([id, item]) => ({
                id,
                who: item.who === 'B' ? 'B' : 'A',
                time: Number(item.time) || Date.now(),
                note: item.note || '',
                milestoneLabel: item.milestoneLabel || '',
                milestoneId: item.milestoneId || '',
                countLabel: item.countLabel || '',
              }));
              list.sort((a, b) => a.time - b.time);
              state.entries = list;
              state.source = 'live';
            } else {
              liveEntriesHasData = false;
              state.entries = fallbackArchive.entries;
              state.source = 'fallback';
            }
            state.loaded = true;
            window.clearTimeout(fallbackTimer);
            emit();
          },
          () => {
            state.loaded = true;
            state.source = 'fallback';
            emit();
          }
        )
      );

      // 2. Existing READ-ONLY: reasons
      unsubs.push(
        onValue(
          ref(db, 'reasons'),
          (snap) => {
            const val = snap.val() as Record<string, Omit<ReasonEntry, 'id'>> | null;
            if (val && Object.keys(val).length > 0) {
              state.reasons = Object.entries(val)
                .map(([id, r]) => ({
                  id,
                  author: (r.author === 'B' ? 'B' : 'A') as Identity,
                  text: r.text || '',
                  time: Number(r.time) || Date.now(),
                }))
                .sort((a, b) => a.time - b.time);
              emit();
            } else if (liveEntriesLoaded && !liveEntriesHasData) {
              state.reasons = fallbackArchive.reasons;
              emit();
            }
          },
          () => {}
        )
      );

      // 3. Existing READ-ONLY: habits
      unsubs.push(
        onValue(
          ref(db, 'habits'),
          (snap) => {
            const val = snap.val() as OurSkyData['habits'] | null;
            if (val && (val.A || val.B)) {
              state.habits = { A: val.A || {}, B: val.B || {} };
              emit();
            }
          },
          () => {}
        )
      );

      // 4. Existing READ-ONLY: checkins
      unsubs.push(
        onValue(
          ref(db, 'checkins'),
          (snap) => {
            const val = snap.val() as OurSkyData['checkins'] | null;
            if (val && (val.A || val.B)) {
              state.checkins = { A: val.A || {}, B: val.B || {} };
              emit();
            }
          },
          () => {}
        )
      );

      // 5. Existing READ-ONLY: cheers
      unsubs.push(
        onValue(
          ref(db, 'cheers'),
          (snap) => {
            const val = snap.val() as OurSkyData['cheers'] | null;
            if (val && (val.A || val.B)) {
              state.cheers = { A: val.A || {}, B: val.B || {} };
              emit();
            }
          },
          () => {}
        )
      );

      // 6. Existing READ-ONLY: milestones
      unsubs.push(
        onValue(
          ref(db, 'milestones'),
          (snap) => {
            const val = snap.val() as Record<string, Omit<MilestoneItem, 'id'>> | null;
            if (val) {
              state.milestones = Object.entries(val).map(([id, m]) => ({ id, ...m }));
              emit();
            }
          },
          () => {}
        )
      );

      // 7. New 2027 Capsule Namespace: capsule2027/bucketList
      unsubs.push(
        onValue(
          ref(db, 'capsule2027/bucketList'),
          (snap) => {
            liveBucketConnected = true;
            const val = snap.val() as Record<string, Omit<BucketItem, 'id'>> | null;
            if (!val || Object.keys(val).length === 0) {
              if (!seededRemoteBucket) {
                seededRemoteBucket = true;
                const seeds = buildSeedBucketList();
                const payload: Record<string, Omit<BucketItem, 'id'>> = {};
                seeds.forEach((s) => {
                  payload[s.id] = {
                    text: s.text,
                    addedBy: s.addedBy,
                    done: s.done,
                    createdAt: s.createdAt,
                    isDefault: true,
                  };
                });
                if (!isDemoWriteGuard) {
                  set(ref(db, 'capsule2027/bucketList'), payload).catch(() => {
                    liveBucketConnected = false;
                  });
                }
                state.bucketList = seeds;
                writeLocalBucketList(seeds);
                emit();
              }
            } else {
              const items: BucketItem[] = Object.entries(val)
                .map(([id, item]) => ({
                  id,
                  text: item.text || '',
                  addedBy: (item.addedBy === 'B' ? 'B' : 'A') as Identity,
                  done: Boolean(item.done),
                  doneAt: item.doneAt,
                  createdAt: Number(item.createdAt) || 0,
                  isDefault: Boolean(item.isDefault),
                }))
                .sort((a, b) => a.createdAt - b.createdAt);
              state.bucketList = items;
              writeLocalBucketList(items);
              emit();
            }
          },
          () => {
            liveBucketConnected = false;
          }
        )
      );

      // 8. New 2027 Capsule Namespace: capsule2027/firstStar2027
      unsubs.push(
        onValue(
          ref(db, 'capsule2027/firstStar2027'),
          (snap) => {
            const val = snap.val() as FirstStar2027 | null;
            if (val && val.time) {
              state.firstStar2027 = {
                who: val.who === 'B' ? 'B' : 'A',
                note: val.note || '',
                time: Number(val.time),
              };
              writeLocalFirstStar(state.firstStar2027);
              emit();
            }
          },
          () => {}
        )
      );

      // 9. New 2027 Capsule Namespace: capsule2027/wishes (shared midnight wishes for Inno & Yuki)
      unsubs.push(
        onValue(
          ref(db, 'capsule2027/wishes'),
          (snap) => {
            liveWishesConnected = true;
            const val = snap.val() as Record<string, Omit<WishEntry, 'id'>> | null;
            if (val && Object.keys(val).length > 0) {
              const list: WishEntry[] = Object.entries(val)
                .map(([id, item]) => ({
                  id,
                  who: (item.who === 'B' ? 'B' : 'A') as Identity,
                  text: item.text || '',
                  createdAt: Number(item.createdAt) || 0,
                }))
                .filter((w) => w.text.trim().length > 0)
                .sort((a, b) => a.createdAt - b.createdAt);
              state.wishes = list;
              writeLocalWishes(list);
              emit();
            } else if (!isDemoWriteGuard) {
              state.wishes = [];
              writeLocalWishes([]);
              emit();
            }
          },
          () => {
            liveWishesConnected = false;
          }
        )
      );

      // 10. New 2027 Capsule Namespace: capsule2027/photoReactions (live darkroom stamps & margin notes)
      unsubs.push(
        onValue(
          ref(db, 'capsule2027/photoReactions'),
          (snap) => {
            livePhotoReactionsConnected = true;
            const val = snap.val() as Record<
              string,
              {
                stamps?: Partial<Record<PhotoStampId, boolean>>;
                notes?: Record<string, Omit<PhotoNote, 'id'>>;
              }
            > | null;
            if (val && typeof val === 'object') {
              const normalized: Record<string, PhotoReaction> = {};
              Object.entries(val).forEach(([photoId, raw]) => {
                const notesList: PhotoNote[] = raw?.notes
                  ? Object.entries(raw.notes)
                      .map(([nid, n]) => ({
                        id: nid,
                        who: (n.who === 'B' ? 'B' : 'A') as Identity,
                        text: n.text || '',
                        createdAt: Number(n.createdAt) || 0,
                      }))
                      .filter((n) => n.text.trim().length > 0)
                      .sort((a, b) => a.createdAt - b.createdAt)
                  : [];
                normalized[photoId] = {
                  stamps: raw?.stamps || {},
                  notes: notesList,
                };
              });
              state.photoReactions = normalized;
              writeLocalPhotoReactions(normalized);
              emit();
            } else if (!isDemoWriteGuard) {
              state.photoReactions = {};
              writeLocalPhotoReactions({});
              emit();
            }
          },
          () => {
            livePhotoReactionsConnected = false;
          }
        )
      );

      // 11. New 2027 Capsule Namespace: capsule2027/presence (live co-viewing & duo portal hold)
      unsubs.push(
        onValue(
          ref(db, 'capsule2027/presence'),
          (snap) => {
            const val = snap.val() as Partial<Record<Identity, PresenceMember>> | null;
            const parseMember = (raw?: PresenceMember | null): PresenceMember | null => {
              if (!raw || typeof raw !== 'object') return null;
              return {
                online: Boolean(raw.online),
                stage: raw.stage || 'open',
                chapter: raw.chapter || 'hub',
                holdingPortal: Boolean(raw.holdingPortal),
                updatedAt: Number(raw.updatedAt) || 0,
              };
            };
            const nextPresence: PresenceState = {
              A: parseMember(val?.A),
              B: parseMember(val?.B),
            };
            state.presence = nextPresence;
            emit();
          },
          () => {}
        )
      );

      // 12. New 2027 Capsule Namespace: capsule2027/skySignals/latest (live shooting stars across both phones)
      unsubs.push(
        onValue(
          ref(db, 'capsule2027/skySignals/latest'),
          (snap) => {
            const val = snap.val() as SkySignal | null;
            if (val && val.id && val.time) {
              state.lastSkySignal = {
                id: String(val.id),
                from: val.from === 'B' ? 'B' : 'A',
                xPct: Number(val.xPct) || 0.25,
                yPct: Number(val.yPct) || 0.2,
                time: Number(val.time),
              };
              emit();
            }
          },
          () => {}
        )
      );
    } catch {
      state.loaded = true;
      state.source = 'fallback';
      emit();
    }
  } else {
    state.loaded = true;
    emit();
  }

  const actions: OurSkyActions = {
    async toggleBucketItem(item: BucketItem) {
      const nextDone = !item.done;
      const doneAt = nextDone ? Date.now() : undefined;

      // Optimistic local update
      state.bucketList = state.bucketList.map((b) =>
        b.id === item.id ? { ...b, done: nextDone, doneAt } : b
      );
      writeLocalBucketList(state.bucketList);
      emit();

      if (db && liveBucketConnected && !isDemoWriteGuard) {
        try {
          await update(ref(db, `capsule2027/bucketList/${item.id}`), {
            done: nextDone,
            doneAt: nextDone ? doneAt : null,
          });
        } catch {
          // Local update already preserved
        }
      }
    },

    async addBucketItem(text: string, addedBy: Identity) {
      const trimmed = text.trim();
      if (!trimmed) return;
      const createdAt = Date.now();

      if (db && liveBucketConnected && !isDemoWriteGuard) {
        try {
          const newRef = push(ref(db, 'capsule2027/bucketList'));
          await set(newRef, {
            text: trimmed,
            addedBy,
            done: false,
            createdAt,
            isDefault: false,
          });
          return;
        } catch {
          // fall through to local save
        }
      }

      const localItem: BucketItem = {
        id: `local-${createdAt}`,
        text: trimmed,
        addedBy,
        done: false,
        createdAt,
        isDefault: false,
      };
      state.bucketList = [...state.bucketList, localItem];
      writeLocalBucketList(state.bucketList);
      emit();
    },

    async deleteBucketItem(id: string) {
      state.bucketList = state.bucketList.filter((b) => b.id !== id);
      writeLocalBucketList(state.bucketList);
      emit();

      if (db && liveBucketConnected && !isDemoWriteGuard) {
        try {
          await remove(ref(db, `capsule2027/bucketList/${id}`));
        } catch {
          // Local state already updated
        }
      }
    },

    async addWish(text: string, who: Identity) {
      const trimmed = text.trim();
      if (!trimmed) return;
      const createdAt = Date.now();

      if (db && liveWishesConnected && !isDemoWriteGuard) {
        try {
          const newRef = push(ref(db, 'capsule2027/wishes'));
          await set(newRef, {
            who,
            text: trimmed,
            createdAt,
          });
          return;
        } catch {
          // fall through to local save
        }
      }

      const localWish: WishEntry = {
        id: `local-wish-${createdAt}`,
        who,
        text: trimmed,
        createdAt,
      };
      state.wishes = [...state.wishes, localWish];
      writeLocalWishes(state.wishes);
      emit();
    },

    async deleteWish(id: string) {
      state.wishes = state.wishes.filter((w) => w.id !== id);
      writeLocalWishes(state.wishes);
      emit();

      if (db && liveWishesConnected && !isDemoWriteGuard) {
        try {
          await remove(ref(db, `capsule2027/wishes/${id}`));
        } catch {
          // Local state already updated
        }
      }
    },

    async togglePhotoStamp(photoId: string, stamp: PhotoStampId) {
      const current = state.photoReactions[photoId] || { stamps: {}, notes: [] };
      const nextVal = !current.stamps[stamp];
      const nextReaction: PhotoReaction = {
        ...current,
        stamps: { ...current.stamps, [stamp]: nextVal },
      };
      state.photoReactions = { ...state.photoReactions, [photoId]: nextReaction };
      writeLocalPhotoReactions(state.photoReactions);
      emit();

      if (db && livePhotoReactionsConnected && !isDemoWriteGuard) {
        try {
          await set(
            ref(db, `capsule2027/photoReactions/${photoId}/stamps/${stamp}`),
            nextVal ? true : null
          );
        } catch {
          // Local fallback already preserved
        }
      }
    },

    async addPhotoNote(photoId: string, text: string, who: Identity) {
      const trimmed = text.trim();
      if (!trimmed) return;
      const createdAt = Date.now();

      if (db && livePhotoReactionsConnected && !isDemoWriteGuard) {
        try {
          const newRef = push(ref(db, `capsule2027/photoReactions/${photoId}/notes`));
          await set(newRef, { who, text: trimmed, createdAt });
          return;
        } catch {
          // fall through to local save
        }
      }

      const current = state.photoReactions[photoId] || { stamps: {}, notes: [] };
      const localNote: PhotoNote = {
        id: `local-pnote-${createdAt}`,
        who,
        text: trimmed,
        createdAt,
      };
      state.photoReactions = {
        ...state.photoReactions,
        [photoId]: { ...current, notes: [...current.notes, localNote] },
      };
      writeLocalPhotoReactions(state.photoReactions);
      emit();
    },

    async deletePhotoNote(photoId: string, noteId: string) {
      const current = state.photoReactions[photoId];
      if (current) {
        state.photoReactions = {
          ...state.photoReactions,
          [photoId]: {
            ...current,
            notes: current.notes.filter((n) => n.id !== noteId),
          },
        };
        writeLocalPhotoReactions(state.photoReactions);
        emit();
      }

      if (db && livePhotoReactionsConnected && !isDemoWriteGuard) {
        try {
          await remove(ref(db, `capsule2027/photoReactions/${photoId}/notes/${noteId}`));
        } catch {
          // Local state already updated
        }
      }
    },

    async updatePresence(
      who: Identity,
      payload: { stage: OpeningStage; chapter: ChapterId; holdingPortal?: boolean }
    ) {
      const member: PresenceMember = {
        online: true,
        stage: payload.stage,
        chapter: payload.chapter,
        holdingPortal: Boolean(payload.holdingPortal),
        updatedAt: Date.now(),
      };
      state.presence = { ...state.presence, [who]: member };
      emit();

      if (db && !isDemoWriteGuard) {
        try {
          const memberRef = ref(db, `capsule2027/presence/${who}`);
          if (!disconnectRegistered.has(who)) {
            disconnectRegistered.add(who);
            onDisconnect(memberRef)
              .update({ online: false, holdingPortal: false })
              .catch(() => {});
          }
          await set(memberRef, member);
        } catch {
          // Keep graceful local state
        }
      }
    },

    async clearPresence(who: Identity) {
      if (state.presence[who]) {
        state.presence = {
          ...state.presence,
          [who]: { ...state.presence[who]!, online: false, holdingPortal: false },
        };
        emit();
      }
      if (db && !isDemoWriteGuard) {
        try {
          await update(ref(db, `capsule2027/presence/${who}`), {
            online: false,
            holdingPortal: false,
            updatedAt: Date.now(),
          });
        } catch {
          // ignore
        }
      }
    },

    async sendSkySignal(from: Identity, xPct?: number, yPct?: number) {
      const signal: SkySignal = {
        id: `${from}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        from,
        xPct: xPct ?? 0.14 + Math.random() * 0.35,
        yPct: yPct ?? 0.1 + Math.random() * 0.24,
        time: Date.now(),
      };
      state.lastSkySignal = signal;
      emit();

      if (db && !isDemoWriteGuard) {
        try {
          await set(ref(db, 'capsule2027/skySignals/latest'), signal);
        } catch {
          // local visual still fires
        }
      }
      return signal;
    },

    async lightFirstStar2027(who: Identity, note: string, alsoPushToMainSkyOverride?: boolean) {
      const payload: FirstStar2027 = {
        who,
        note: note.trim(),
        time: Date.now(),
      };

      state.firstStar2027 = payload;
      writeLocalFirstStar(payload);

      // Also add visually into current sky entries if not already present
      const syntheticId = `first-star-2027-${payload.time}`;
      if (!state.entries.some((e) => e.milestoneLabel === 'First star of 2027')) {
        state.entries = [
          ...state.entries,
          {
            id: syntheticId,
            who: payload.who,
            time: payload.time,
            note: payload.note,
            milestoneLabel: 'First star of 2027',
          },
        ];
      }
      emit();

      const shouldPushMain =
        alsoPushToMainSkyOverride !== undefined
          ? alsoPushToMainSkyOverride
          : CONFIG.firebase.alsoPushToMainSky;

      if (db && !isDemoWriteGuard) {
        try {
          await set(ref(db, 'capsule2027/firstStar2027'), payload);
          if (shouldPushMain) {
            await set(push(ref(db, 'entries')), {
              who: payload.who,
              time: payload.time,
              note: payload.note,
              milestoneLabel: 'First star of 2027',
              milestoneId: 'first-star-2027',
              countLabel: '',
            });
          }
        } catch {
          // Local persistence already succeeded
        }
      }

      return payload;
    },
  };

  return {
    unsubscribe: () => {
      window.clearTimeout(fallbackTimer);
      unsubs.forEach((fn) => fn());
    },
    actions,
  };
}
