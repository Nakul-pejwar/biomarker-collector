import { Directory, File, Paths } from 'expo-file-system';
import { CollectionSession } from '../types/session';

const APP_FOLDER_NAME = 'Collecto';
const SESSIONS_SUBDIR = 'sessions';

function getQueueRootDir(): Directory {
  const appRoot = new Directory(Paths.document, APP_FOLDER_NAME);
  if (!appRoot.exists) {
    appRoot.create({ intermediates: true, idempotent: true });
  }
  const dir = new Directory(appRoot, SESSIONS_SUBDIR);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function getSessionDir(sessionId: string): Directory {
  const root = getQueueRootDir();
  const sessionDir = new Directory(root, sessionId);
  if (!sessionDir.exists) {
    sessionDir.create({ intermediates: true, idempotent: true });
  }
  return sessionDir;
}

/**
 * Persists a captured media file into the session's permanent local directory
 * so temporary camera/audio cache files are not purged by the OS.
 */
export async function persistSessionMedia(
  sessionId: string,
  sourceUri: string,
  targetFilename: string
): Promise<string> {
  const sessionDir = getSessionDir(sessionId);
  const destFile = new File(sessionDir, targetFilename);

  if (sourceUri === destFile.uri) {
    return destFile.uri;
  }

  try {
    const srcFile = new File(sourceUri);
    if (srcFile.exists) {
      if (destFile.exists) {
        destFile.delete();
      }
      await srcFile.copy(destFile);
      return destFile.uri;
    }
  } catch {
    // If sourceUri is a synthetic/mock URI during simulator testing, fall back gracefully.
  }

  return sourceUri;
}

export async function saveSessionToQueue(session: CollectionSession): Promise<void> {
  const sessionDir = getSessionDir(session.sessionId);
  const metaFile = new File(sessionDir, 'session_meta.json');
  metaFile.write(JSON.stringify(session, null, 2));
}

export async function listQueuedSessions(): Promise<CollectionSession[]> {
  const root = getQueueRootDir();
  const entries = root.list();
  const sessions: CollectionSession[] = [];

  for (const entry of entries) {
    if (entry instanceof Directory) {
      const metaFile = new File(entry, 'session_meta.json');
      if (metaFile.exists) {
        try {
          const raw = await metaFile.text();
          const parsed = JSON.parse(raw) as CollectionSession;
          if (parsed.status === 'queued_for_upload') {
            sessions.push(parsed);
          }
        } catch {
          // Skip corrupted metadata files
        }
      }
    }
  }

  return sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function markSessionSynced(session: CollectionSession): Promise<void> {
  const updated: CollectionSession = {
    ...session,
    status: 'synced',
    updatedAt: new Date().toISOString(),
  };
  await saveSessionToQueue(updated);
}
