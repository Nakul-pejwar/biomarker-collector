import { Directory, File, Paths } from 'expo-file-system';
import { updateQueueSession } from './queueService';
import { StorageTargetType } from './storageTargetService';
import { isSupabaseConfigured, uploadMediaFile } from './supabaseClient';

const APP_FOLDER_NAME = 'Collecto';
const OFFLINE_QUEUE_DIR = 'offline_queue';

export interface OfflineKioskSessionRecord {
  sessionId: string;
  subjectCode: string;
  fullName: string;
  storageType: StorageTargetType;
  status: 'pending_sync' | 'synced';
  localPaths: {
    eightFingers?: string;
    bothThumbs?: string;
    tongue?: string;
    voice: string;
    video?: string;
  };
  qualityReport: Record<string, unknown>;
  completedAt: string;
}

function getOfflineQueueDir(): Directory {
  const appRoot = new Directory(Paths.document, APP_FOLDER_NAME);
  if (!appRoot.exists) {
    appRoot.create({ intermediates: true, idempotent: true });
  }
  const dir = new Directory(appRoot, OFFLINE_QUEUE_DIR);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export async function savePendingKioskSession(
  record: OfflineKioskSessionRecord
): Promise<void> {
  const dir = getOfflineQueueDir();
  const file = new File(dir, `${record.sessionId}.json`);
  file.write(JSON.stringify(record, null, 2));
}

export async function listCompletedOfflineSessionIds(): Promise<Set<string>> {
  const dir = getOfflineQueueDir();
  const entries = dir.list();
  const ids = new Set<string>();

  for (const entry of entries) {
    if (entry instanceof File && entry.name.endsWith('.json')) {
      try {
        const raw = await entry.text();
        const parsed = JSON.parse(raw) as OfflineKioskSessionRecord;
        if (parsed.sessionId) {
          ids.add(parsed.sessionId);
        }
      } catch {
        // Skip corrupted queue files
      }
    }
  }

  return ids;
}

export async function listPendingKioskSessions(): Promise<OfflineKioskSessionRecord[]> {
  const dir = getOfflineQueueDir();
  const entries = dir.list();
  const pending: OfflineKioskSessionRecord[] = [];

  for (const entry of entries) {
    if (entry instanceof File && entry.name.endsWith('.json')) {
      try {
        const raw = await entry.text();
        const parsed = JSON.parse(raw) as OfflineKioskSessionRecord;
        if (parsed.status === 'pending_sync') {
          pending.push(parsed);
        }
      } catch {
        // Skip corrupted queue files
      }
    }
  }

  return pending;
}

export async function uploadSingleOfflineKioskSession(
  record: OfflineKioskSessionRecord
): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured.');
  }

  const prefix = `${record.subjectCode}/${record.sessionId}`;
  const [eightFingersPath, thumbsPath, tonguePath, voicePath, captureVideoPath] =
    await Promise.all([
      record.localPaths.eightFingers
        ? uploadMediaFile(
            record.localPaths.eightFingers,
            `${prefix}/eight_fingers.jpg`,
            'image/jpeg'
          )
        : Promise.resolve(null),
      record.localPaths.bothThumbs
        ? uploadMediaFile(
            record.localPaths.bothThumbs,
            `${prefix}/both_thumbs.jpg`,
            'image/jpeg'
          )
        : Promise.resolve(null),
      record.localPaths.tongue
        ? uploadMediaFile(
            record.localPaths.tongue,
            `${prefix}/tongue.jpg`,
            'image/jpeg'
          )
        : Promise.resolve(null),
      uploadMediaFile(record.localPaths.voice, `${prefix}/voice.wav`, 'audio/wav'),
      record.localPaths.video
        ? uploadMediaFile(
            record.localPaths.video,
            `${prefix}/capture_video.mp4`,
            'video/mp4'
          )
        : Promise.resolve(null),
    ]);

  const basePatch = {
    status: 'completed' as const,
    current_step: 'completed' as const,
    both_hands_path: eightFingersPath,
    thumbs_path: thumbsPath,
    left_hand_path: null,
    right_hand_path: null,
    tongue_path: tonguePath,
    voice_path: voicePath,
    quality_report: record.qualityReport,
    completed_at: record.completedAt,
  };

  try {
    await updateQueueSession(record.sessionId, {
      ...basePatch,
      capture_video_path: captureVideoPath,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('capture_video_path')) {
      await updateQueueSession(record.sessionId, basePatch);
    } else {
      throw err;
    }
  }

  await savePendingKioskSession({
    ...record,
    status: 'synced',
  });
}

export async function syncPendingKioskSessions(): Promise<{
  uploaded: number;
  failed: number;
}> {
  const pending = await listPendingKioskSessions();
  let uploaded = 0;
  let failed = 0;

  for (const record of pending) {
    try {
      await uploadSingleOfflineKioskSession(record);
      uploaded += 1;
    } catch {
      failed += 1;
    }
  }

  return { uploaded, failed };
}
