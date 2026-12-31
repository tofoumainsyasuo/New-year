import type { CapsuleConfig } from '../types';

export interface SectionReadiness {
  id: 'launch' | 'wrapped' | 'highlights' | 'bucketlist' | 'letter';
  completed: number;
  total: number;
}

export interface MediaSlotStatus {
  assetPath: string;
  publicUploadPath: string;
  label: string;
  attachedLocally: boolean;
}

export interface CuratorReadiness {
  completedFields: number;
  totalFields: number;
  remainingPlaceholders: number;
  percentComplete: number;
  sections: SectionReadiness[];
  mediaSlots: MediaSlotStatus[];
}

export function isPlaceholderValue(value: string): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return true;
  return /\[[^\]]+\]/.test(trimmed);
}

export function mergeDraftConfig(base: CapsuleConfig, draft: unknown): CapsuleConfig {
  if (!draft || typeof draft !== 'object') return base;
  const d = draft as Partial<CapsuleConfig>;
  return {
    couple: {
      ...base.couple,
      ...(d.couple && typeof d.couple === 'object' ? d.couple : {}),
    },
    unlockDate: typeof d.unlockDate === 'string' && d.unlockDate.trim() ? d.unlockDate : base.unlockDate,
    bypassCountdownForPreview:
      typeof d.bypassCountdownForPreview === 'boolean'
        ? d.bypassCountdownForPreview
        : base.bypassCountdownForPreview,
    // Always preserve committed Firebase credentials while allowing alsoPushToMainSky toggle
    firebase: {
      ...base.firebase,
      alsoPushToMainSky:
        typeof d.firebase?.alsoPushToMainSky === 'boolean'
          ? d.firebase.alsoPushToMainSky
          : base.firebase.alsoPushToMainSky,
    },
    introNote: {
      ...base.introNote,
      ...(d.introNote && typeof d.introNote === 'object' ? d.introNote : {}),
      paragraphs: Array.isArray(d.introNote?.paragraphs)
        ? d.introNote.paragraphs
        : base.introNote.paragraphs,
    },
    wrapped: {
      timeTogether: {
        ...base.wrapped.timeTogether,
        ...(d.wrapped?.timeTogether || {}),
      },
      coreMemory: {
        ...base.wrapped.coreMemory,
        ...(d.wrapped?.coreMemory || {}),
      },
      phraseOfTheYear: {
        ...base.wrapped.phraseOfTheYear,
        ...(d.wrapped?.phraseOfTheYear || {}),
      },
      comfortShow: {
        ...base.wrapped.comfortShow,
        ...(d.wrapped?.comfortShow || {}),
      },
      topSoundtrack: Array.isArray(d.wrapped?.topSoundtrack)
        ? d.wrapped.topSoundtrack
        : base.wrapped.topSoundtrack,
    },
    highlights: Array.isArray(d.highlights) && d.highlights.length > 0 ? d.highlights : base.highlights,
    bucketList: Array.isArray(d.bucketList) ? d.bucketList : base.bucketList,
    music: {
      ...base.music,
      ...(d.music && typeof d.music === 'object' ? d.music : {}),
    },
    letter: {
      ...base.letter,
      ...(d.letter && typeof d.letter === 'object' ? d.letter : {}),
      paragraphs: Array.isArray(d.letter?.paragraphs)
        ? d.letter.paragraphs
        : base.letter.paragraphs,
    },
  };
}

function countReady(values: string[]): { completed: number; total: number } {
  const total = values.length;
  let completed = 0;
  for (const v of values) {
    if (!isPlaceholderValue(v)) completed += 1;
  }
  return { completed, total };
}

function toPublicPath(assetPath: string): string {
  const cleaned = assetPath.replace(/^\/+/, '');
  return cleaned.startsWith('public/') ? cleaned : `public/${cleaned}`;
}

export function computeCuratorReadiness(
  config: CapsuleConfig,
  attachedMediaPaths: Set<string> = new Set()
): CuratorReadiness {
  const launchFields = [
    config.couple.nameA,
    config.couple.nameB,
    config.couple.footerSignature,
    config.unlockDate,
    config.introNote.eyebrow,
    config.introNote.heading,
    ...config.introNote.paragraphs,
  ];

  const wrappedFields = [
    config.wrapped.timeTogether.value,
    config.wrapped.timeTogether.caption,
    config.wrapped.coreMemory.title,
    config.wrapped.coreMemory.date,
    config.wrapped.coreMemory.detail,
    config.wrapped.phraseOfTheYear.phrase,
    config.wrapped.phraseOfTheYear.context,
    config.wrapped.comfortShow.title,
    config.wrapped.comfortShow.note,
    ...config.wrapped.topSoundtrack.flatMap((t) => [t.title, t.artist, t.note]),
  ];

  const highlightsFields = config.highlights.flatMap((h) => [h.date, h.location, h.caption]);
  const bucketFields = config.bucketList.map((b) => b.text);
  const letterFields = [
    config.music.title,
    config.music.artist,
    config.letter.eyebrow,
    config.letter.salutation,
    ...config.letter.paragraphs,
    config.letter.closing,
    config.letter.signature,
    config.letter.secretPS,
  ];

  const sections: SectionReadiness[] = [
    { id: 'launch', ...countReady(launchFields) },
    { id: 'wrapped', ...countReady(wrappedFields) },
    { id: 'highlights', ...countReady(highlightsFields) },
    { id: 'bucketlist', ...countReady(bucketFields) },
    { id: 'letter', ...countReady(letterFields) },
  ];

  const completedFields = sections.reduce((sum, s) => sum + s.completed, 0);
  const totalFields = sections.reduce((sum, s) => sum + s.total, 0);
  const remainingPlaceholders = Math.max(0, totalFields - completedFields);
  const percentComplete = totalFields > 0 ? Math.round((completedFields / totalFields) * 100) : 100;

  const mediaSlots: MediaSlotStatus[] = [];
  config.wrapped.topSoundtrack.forEach((track, idx) => {
    mediaSlots.push({
      assetPath: track.coverPath,
      publicUploadPath: toPublicPath(track.coverPath),
      label: `Soundtrack #${idx + 1} Cover`,
      attachedLocally: attachedMediaPaths.has(track.coverPath),
    });
  });
  config.highlights.forEach((photo, idx) => {
    mediaSlots.push({
      assetPath: photo.imagePath,
      publicUploadPath: toPublicPath(photo.imagePath),
      label: `Highlight Frame #${idx + 1}`,
      attachedLocally: attachedMediaPaths.has(photo.imagePath),
    });
  });
  mediaSlots.push({
    assetPath: config.music.mp3Path,
    publicUploadPath: toPublicPath(config.music.mp3Path),
    label: 'Vinyl Record MP3',
    attachedLocally: attachedMediaPaths.has(config.music.mp3Path),
  });

  return {
    completedFields,
    totalFields,
    remainingPlaceholders,
    percentComplete,
    sections,
    mediaSlots,
  };
}

export function serializeConfigTs(config: CapsuleConfig): string {
  const json = JSON.stringify(config, null, 2);
  return `import type { CapsuleConfig } from './types';

/**
 * Our Sky — 2027 New Year's Capsule Configuration
 * Exported from Private Curator Studio.
 */
export const CONFIG: CapsuleConfig = ${json};
`;
}

export function buildGitHubChecklist(
  config: CapsuleConfig,
  attachedMediaNames: Record<string, string> = {}
): string {
  const readiness = computeCuratorReadiness(config, new Set(Object.keys(attachedMediaNames)));
  const lines: string[] = [
    'OUR SKY — 2027 CAPSULE GITHUB UPLOAD CHECKLIST',
    '==============================================',
    '',
    '1. Replace src/config.ts in your repository with the downloaded config.ts file.',
    '2. Upload your personal photos, covers, and MP3 to these exact repository paths:',
    '',
  ];

  readiness.mediaSlots.forEach((slot) => {
    const srcName = attachedMediaNames[slot.assetPath];
    const status = srcName ? `[previewed from ${srcName}]` : '[pending upload]';
    lines.push(`   - ${slot.publicUploadPath}  (${slot.label})  ${status}`);
  });

  lines.push('');
  lines.push('3. Commit & push to GitHub, then enable GitHub Pages (Source: GitHub Actions).');
  return lines.join('\n');
}
