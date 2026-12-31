import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CONFIG } from '../config';
import type { CapsuleConfig, Identity } from '../types';
import { mergeDraftConfig } from '../utils/curatorLogic';
import {
  clearAllMediaDrafts,
  deleteMediaDraft,
  loadAllMediaDrafts,
  saveMediaDraft,
} from '../utils/mediaDraftStore';

const DRAFT_STORAGE_KEY = 'oursky_2027_curator_draft_v1';

export interface MediaFileMeta {
  name: string;
  size: number;
  type: string;
}

interface CapsuleConfigContextValue {
  config: CapsuleConfig;
  hasDraft: boolean;
  mediaUrls: Record<string, string>;
  mediaMeta: Record<string, MediaFileMeta>;
  resolveMediaUrl: (assetPath: string) => string;
  nameFor: (who: Identity) => string;
  updateConfig: (updater: (prev: CapsuleConfig) => CapsuleConfig) => void;
  attachMediaFile: (assetPath: string, file: File) => Promise<void>;
  removeMediaFile: (assetPath: string) => Promise<void>;
  resetDraft: () => Promise<void>;
}

const CapsuleConfigContext = createContext<CapsuleConfigContextValue | null>(null);

function loadInitialDraft(): { config: CapsuleConfig; hasDraft: boolean } {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return { config: CONFIG, hasDraft: false };
    const parsed = JSON.parse(raw);
    return { config: mergeDraftConfig(CONFIG, parsed), hasDraft: true };
  } catch {
    return { config: CONFIG, hasDraft: false };
  }
}

export const CapsuleConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = useMemo(() => loadInitialDraft(), []);
  const [config, setConfig] = useState<CapsuleConfig>(initial.config);
  const [hasTextDraft, setHasTextDraft] = useState<boolean>(initial.hasDraft);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [mediaMeta, setMediaMeta] = useState<Record<string, MediaFileMeta>>({});
  const urlsRef = useRef<Record<string, string>>({});

  // Hydrate any locally attached photos, album covers, or MP3 audio from IndexedDB
  useEffect(() => {
    let active = true;
    loadAllMediaDrafts().then((records) => {
      if (!active || records.length === 0) return;
      const nextUrls: Record<string, string> = {};
      const nextMeta: Record<string, MediaFileMeta> = {};
      records.forEach((rec) => {
        nextUrls[rec.assetPath] = URL.createObjectURL(rec.blob);
        nextMeta[rec.assetPath] = { name: rec.name, size: rec.size, type: rec.type };
      });
      urlsRef.current = nextUrls;
      setMediaUrls(nextUrls);
      setMediaMeta(nextMeta);
    });

    return () => {
      active = false;
      Object.values(urlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = {};
    };
  }, []);

  const updateConfig = useCallback((updater: (prev: CapsuleConfig) => CapsuleConfig) => {
    setConfig((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
    setHasTextDraft(true);
  }, []);

  const attachMediaFile = useCallback(async (assetPath: string, file: File) => {
    const record = await saveMediaDraft(assetPath, file);
    const nextUrl = URL.createObjectURL(record.blob);
    setMediaUrls((prev) => {
      if (prev[assetPath]) URL.revokeObjectURL(prev[assetPath]);
      const updated = { ...prev, [assetPath]: nextUrl };
      urlsRef.current = updated;
      return updated;
    });
    setMediaMeta((prev) => ({
      ...prev,
      [assetPath]: { name: record.name, size: record.size, type: record.type },
    }));
  }, []);

  const removeMediaFile = useCallback(async (assetPath: string) => {
    await deleteMediaDraft(assetPath);
    setMediaUrls((prev) => {
      if (prev[assetPath]) URL.revokeObjectURL(prev[assetPath]);
      const next = { ...prev };
      delete next[assetPath];
      urlsRef.current = next;
      return next;
    });
    setMediaMeta((prev) => {
      const next = { ...prev };
      delete next[assetPath];
      return next;
    });
  }, []);

  const resetDraft = useCallback(async () => {
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    await clearAllMediaDrafts();
    Object.values(urlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current = {};
    setMediaUrls({});
    setMediaMeta({});
    setConfig(CONFIG);
    setHasTextDraft(false);
  }, []);

  const resolveMediaUrl = useCallback(
    (assetPath: string) => mediaUrls[assetPath] || assetPath,
    [mediaUrls]
  );

  const nameFor = useCallback(
    (who: Identity) => (who === 'A' ? config.couple.nameA : config.couple.nameB),
    [config.couple.nameA, config.couple.nameB]
  );

  const hasDraft = hasTextDraft || Object.keys(mediaUrls).length > 0;

  const value = useMemo<CapsuleConfigContextValue>(
    () => ({
      config,
      hasDraft,
      mediaUrls,
      mediaMeta,
      resolveMediaUrl,
      nameFor,
      updateConfig,
      attachMediaFile,
      removeMediaFile,
      resetDraft,
    }),
    [
      config,
      hasDraft,
      mediaUrls,
      mediaMeta,
      resolveMediaUrl,
      nameFor,
      updateConfig,
      attachMediaFile,
      removeMediaFile,
      resetDraft,
    ]
  );

  return <CapsuleConfigContext.Provider value={value}>{children}</CapsuleConfigContext.Provider>;
};

export function useCapsuleConfig(): CapsuleConfigContextValue {
  const ctx = useContext(CapsuleConfigContext);
  if (!ctx) {
    return {
      config: CONFIG,
      hasDraft: false,
      mediaUrls: {},
      mediaMeta: {},
      resolveMediaUrl: (p) => p,
      nameFor: (who) => (who === 'A' ? CONFIG.couple.nameA : CONFIG.couple.nameB),
      updateConfig: () => {},
      attachMediaFile: async () => {},
      removeMediaFile: async () => {},
      resetDraft: async () => {},
    };
  }
  return ctx;
}
