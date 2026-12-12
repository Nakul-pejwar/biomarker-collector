import { CollectionSession } from '../types/session';
import { listQueuedSessions, markSessionSynced } from './localQueueService';
import { uploadMediaFile, upsertSessionMetadata } from './supabaseClient';

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

export async function syncSingleSession(session: CollectionSession): Promise<CollectionSession> {
  const prefix = `${session.subjectId}/${session.sessionId}`;
  const updated: CollectionSession = { ...session };

  if (updated.leftHand) {
    const remotePath = await withRetry(() =>
      uploadMediaFile(updated.leftHand!.localUri, `${prefix}/left_nails.jpg`, 'image/jpeg')
    );
    updated.leftHand = { ...updated.leftHand, remotePath };
  }

  if (updated.rightHand) {
    const remotePath = await withRetry(() =>
      uploadMediaFile(updated.rightHand!.localUri, `${prefix}/right_nails.jpg`, 'image/jpeg')
    );
    updated.rightHand = { ...updated.rightHand, remotePath };
  }

  if (updated.tongue) {
    const remotePath = await withRetry(() =>
      uploadMediaFile(updated.tongue!.localUri, `${prefix}/tongue.jpg`, 'image/jpeg')
    );
    updated.tongue = { ...updated.tongue, remotePath };
  }

  if (updated.voice) {
    const remotePath = await withRetry(() =>
      uploadMediaFile(updated.voice!.localUri, `${prefix}/voice.wav`, 'audio/wav')
    );
    updated.voice = { ...updated.voice, remotePath };
  }

  await withRetry(() => upsertSessionMetadata(updated));
  await markSessionSynced(updated);
  return { ...updated, status: 'synced' };
}

export async function syncAllQueuedSessions(): Promise<{
  uploaded: number;
  failed: number;
}> {
  const queued = await listQueuedSessions();
  let uploaded = 0;
  let failed = 0;

  for (const session of queued) {
    try {
      await syncSingleSession(session);
      uploaded += 1;
    } catch {
      failed += 1;
    }
  }

  return { uploaded, failed };
}
