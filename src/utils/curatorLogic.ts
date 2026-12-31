import type { CapsuleConfig } from '../types';

export type SectionId = 'launch' | 'wrapped' | 'highlights' | 'bucketlist' | 'letter';

export interface SectionReadiness {
  id: SectionId;
  label: string;
  completed: number;
  total: number;
}

export interface MediaSlot {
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
  mediaSlots: MediaSlot[];
}

export function isPlaceholderValue(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.startsWith('[') && trimmed.endsWith(']');
}

function countReadyStrings(value: unknown): { completed: number; total: number; placeholders: number } {
  if (typeof value === 'string') {
    return {
      completed: isPlaceholderValue(value) || value.trim() === '' ? 0 : 1,
      total: 1,
      placeholders: isPlaceholderValue(value) ? 1 : 0,
    };
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return { completed: 1, total: 1, placeholders: 0 };
  }
  if (Array.isArray(value)) {
    return value.reduce(
      (acc, item) => {
        const next = countReadyStrings(item);
        acc.completed += next.completed;
        acc.total += next.total;
        acc.placeholders += next.placeholders;
        return acc;
      },
      { completed: 0, total: 0, placeholders: 0 }
    );
  }
  if (value && typeof value === 'object') {
    return Object.values(value).reduce(
      (acc, item) => {
        const next = countReadyStrings(item);
        acc.completed += next.completed;
        acc.total += next.total;
        acc.placeholders += next.placeholders;
        return acc;
      },
      { completed: 0, total: 0, placeholders: 0 }
    );
  }
  return { completed: 0, total: 0, placeholders: 0 };
}

function sectionReadiness(
  id: SectionId,
  label: string,
  value: unknown
): SectionReadiness {
  const counts = countReadyStrings(value);
  return { id, label, completed: counts.completed, total: counts.total };
}

export function computeCuratorReadiness(
  config: CapsuleConfig,
  attachedAssetPaths: Set<string>
): CuratorReadiness {
  const sections: SectionReadiness[] = [
    sectionReadiness('launch', 'Launch & Intro', {
      couple: config.couple,
      unlockDate: config.unlockDate,
      introNote: config.introNote,
    }),
    sectionReadiness('wrapped', '2026 Wrapped', config.wrapped),
    sectionReadiness('highlights', 'Highlights', config.highlights),
    sectionReadiness('bucketlist', 'Bucket List', config.bucketList),
    sectionReadiness(
      'letter',
      'Song, Letter & Export',
      { music: config.music, letter: config.letter, firebase: config.firebase }
    ),
  ];

  const mediaPaths = [
    ...config.highlights.map((photo, index) => ({
      assetPath: photo.imagePath,
      publicUploadPath: `public/${photo.imagePath}`,
      label: `Highlight ${index + 1}`,
    })),
    ...config.wrapped.topSoundtrack.map((track, index) => ({
      assetPath: track.coverPath,
      publicUploadPath: `public/${track.coverPath}`,
      label: `Album cover ${index + 1}`,
    })),
    {
      assetPath: config.music.mp3Path,
      publicUploadPath: `public/${config.music.mp3Path}`,
      label: 'Song MP3',
    },
  ].map((slot) => ({
    ...slot,
    attachedLocally: attachedAssetPaths.has(slot.assetPath),
  }));

  const counts = countReadyStrings(config);
  const percentComplete =
    counts.total === 0 ? 100 : Math.round((counts.completed / counts.total) * 100);

  return {
    completedFields: counts.completed,
    totalFields: counts.total,
    remainingPlaceholders: counts.placeholders,
    percentComplete,
    sections,
    mediaSlots: mediaPaths,
  };
}

export function mergeDraftConfig(base: CapsuleConfig, draft: unknown): CapsuleConfig {
  const merge = (current: unknown, incoming: unknown): unknown => {
    if (Array.isArray(incoming)) return incoming;
    if (incoming && typeof incoming === 'object' && current && typeof current === 'object') {
      const next = { ...(current as Record<string, unknown>) };
      for (const [key, value] of Object.entries(incoming as Record<string, unknown>)) {
        next[key] = merge((current as Record<string, unknown>)[key], value);
      }
      return next;
    }
    return incoming === undefined ? current : incoming;
  };

  return merge(base, draft) as CapsuleConfig;
}

export function serializeConfigTs(config: CapsuleConfig): string {
  const body = JSON.stringify(config, null, 2);
  return `import type { CapsuleConfig } from './types';\n\nexport const CONFIG: CapsuleConfig = ${body};\n\nexport function nameFor(who: 'A' | 'B'): string {\n  return who === 'A' ? CONFIG.couple.nameA : CONFIG.couple.nameB;\n}\n\nexport function otherOf(who: 'A' | 'B'): 'A' | 'B' {\n  return who === 'A' ? 'B' : 'A';\n}\n`;
}

export function buildGitHubChecklist(
  config: CapsuleConfig,
  attachedMediaNames: Record<string, string>
): string {
  const mediaLines = [
    ...config.highlights.map((photo) => `- public/${photo.imagePath} (highlight photo)`),
    ...config.wrapped.topSoundtrack.map((track) => `- public/${track.coverPath} (album cover)`),
    `- public/${config.music.mp3Path} (song MP3)`,
  ];

  const lines = [
    '2027 Capsule GitHub Upload Checklist',
    '',
    '1. Replace src/config.ts with the downloaded config.ts file.',
    '2. Upload the following media files to the exact repository paths:',
    ...mediaLines,
    '',
    'Locally previewed in this browser:',
    ...Object.entries(attachedMediaNames).map(([path, name]) => `- ${path}: ${name}`),
    '',
    '3. Commit and push to main.',
  ];
  return lines.join('\n');
}
