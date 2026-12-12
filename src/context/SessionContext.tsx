import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import {
  DEFAULT_QUALITY_THRESHOLDS,
  QualityThresholds,
  fetchRemoteThresholds,
} from '../config/qualityThresholds';
import {
  CaptureMode,
  CollectionSession,
  ModalityAsset,
  ModalityKey,
  ParticipantDemographics,
} from '../types/session';
import {
  listQueuedSessions,
  saveSessionToQueue,
} from '../services/localQueueService';
import { syncAllQueuedSessions } from '../services/syncService';

interface SessionContextValue {
  collectorId: string | null;
  activeSession: CollectionSession | null;
  thresholds: QualityThresholds;
  pendingSessions: CollectionSession[];
  isSyncing: boolean;
  login: (collectorId: string) => void;
  logout: () => void;
  refreshThresholds: (endpointUrl?: string) => Promise<QualityThresholds>;
  startNewSession: (params: {
    subjectId: string;
    mode: CaptureMode;
    demographics: ParticipantDemographics;
  }) => CollectionSession;
  setModalityAsset: (modality: ModalityKey, asset: ModalityAsset) => void;
  queueActiveSession: () => Promise<CollectionSession | null>;
  refreshPendingQueue: () => Promise<void>;
  syncPendingSessions: () => Promise<{ uploaded: number; failed: number }>;
  clearActiveSession: () => void;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

function generateSessionId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `sess_${ts}_${rand}`;
}

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [collectorId, setCollectorId] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<CollectionSession | null>(null);
  const [thresholds, setThresholds] = useState<QualityThresholds>(DEFAULT_QUALITY_THRESHOLDS);
  const [pendingSessions, setPendingSessions] = useState<CollectionSession[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  const refreshPendingQueue = useCallback(async () => {
    const queued = await listQueuedSessions();
    setPendingSessions(queued);
  }, []);

  useEffect(() => {
    void refreshPendingQueue();
  }, [refreshPendingQueue]);

  const login = useCallback((id: string) => {
    setCollectorId(id.trim());
  }, []);

  const logout = useCallback(() => {
    setCollectorId(null);
    setActiveSession(null);
  }, []);

  const refreshThresholds = useCallback(async (endpointUrl?: string) => {
    const latest = await fetchRemoteThresholds(endpointUrl);
    setThresholds(latest);
    return latest;
  }, []);

  const startNewSession = useCallback(
    ({
      subjectId,
      mode,
      demographics,
    }: {
      subjectId: string;
      mode: CaptureMode;
      demographics: ParticipantDemographics;
    }): CollectionSession => {
      const now = new Date().toISOString();
      const session: CollectionSession = {
        sessionId: generateSessionId(),
        subjectId: subjectId.trim(),
        collectorId: collectorId ?? 'anonymous_collector',
        mode,
        deviceModel: `${Platform.OS}-${String(Platform.Version)}`,
        demographics,
        status: 'in_progress',
        createdAt: now,
        updatedAt: now,
      };
      setActiveSession(session);
      return session;
    },
    [collectorId]
  );

  const setModalityAsset = useCallback((modality: ModalityKey, asset: ModalityAsset) => {
    setActiveSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [modality]: asset,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const queueActiveSession = useCallback(async (): Promise<CollectionSession | null> => {
    if (!activeSession) return null;
    const queued: CollectionSession = {
      ...activeSession,
      status: 'queued_for_upload',
      updatedAt: new Date().toISOString(),
    };
    await saveSessionToQueue(queued);
    setActiveSession(queued);
    await refreshPendingQueue();
    return queued;
  }, [activeSession, refreshPendingQueue]);

  const syncPendingSessions = useCallback(async () => {
    setIsSyncing(true);
    try {
      const result = await syncAllQueuedSessions();
      await refreshPendingQueue();
      return result;
    } finally {
      setIsSyncing(false);
    }
  }, [refreshPendingQueue]);

  const clearActiveSession = useCallback(() => {
    setActiveSession(null);
  }, []);

  return (
    <SessionContext.Provider
      value={{
        collectorId,
        activeSession,
        thresholds,
        pendingSessions,
        isSyncing,
        login,
        logout,
        refreshThresholds,
        startNewSession,
        setModalityAsset,
        queueActiveSession,
        refreshPendingQueue,
        syncPendingSessions,
        clearActiveSession,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
};

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return ctx;
}
