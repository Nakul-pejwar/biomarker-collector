import { Directory, File, Paths } from 'expo-file-system';
import {
  EncodingType,
  StorageAccessFramework,
  readAsStringAsync,
  writeAsStringAsync,
} from 'expo-file-system/legacy';

const CONFIG_FILE = 'storage_config.json';
const APP_FOLDER_NAME = 'Collecto';
const SESSIONS_SUBDIR = 'sessions';

const safDirPromiseCache = new Map<string, Promise<string>>();

export type StorageTargetType = 'sd_card' | 'internal';

export interface StorageTarget {
  type: StorageTargetType;
  label: string;
  sdCardUri?: string;
}

function getConfigFile(): File {
  return new File(Paths.document, CONFIG_FILE);
}

export async function getSavedSdCardUri(): Promise<string | null> {
  try {
    const file = getConfigFile();
    if (!file.exists) return null;
    const raw = await file.text();
    const parsed = JSON.parse(raw) as { sdCardUri?: string };
    return parsed.sdCardUri ?? null;
  } catch {
    return null;
  }
}

export async function saveSdCardUri(uri: string): Promise<void> {
  const file = getConfigFile();
  file.write(JSON.stringify({ sdCardUri: uri, updatedAt: new Date().toISOString() }));
}

export async function clearSdCardUri(): Promise<void> {
  try {
    const file = getConfigFile();
    if (file.exists) file.delete();
  } catch {
    // Ignore cleanup errors
  }
}

export async function pickSdCardDirectory(): Promise<string | null> {
  const perm = await StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!perm.granted || !perm.directoryUri) {
    return null;
  }
  await saveSdCardUri(perm.directoryUri);
  return perm.directoryUri;
}

/**
 * Prefers the configured SD card folder if present and accessible;
 * otherwise falls back cleanly to private Internal App Storage.
 */
export async function resolveStorageTarget(): Promise<StorageTarget> {
  const sdUri = await getSavedSdCardUri();
  if (sdUri) {
    try {
      await StorageAccessFramework.readDirectoryAsync(sdUri);
      return {
        type: 'sd_card',
        label: 'SD Card',
        sdCardUri: sdUri,
      };
    } catch {
      // SD card removed, unmounted, or permission revoked -> fallback to internal
    }
  }

  return {
    type: 'internal',
    label: 'Internal',
  };
}

function ensureInternalSessionDir(sessionId: string): Directory {
  const appRoot = new Directory(Paths.document, APP_FOLDER_NAME);
  if (!appRoot.exists) {
    appRoot.create({ intermediates: true, idempotent: true });
  }
  const sessionsRoot = new Directory(appRoot, SESSIONS_SUBDIR);
  if (!sessionsRoot.exists) {
    sessionsRoot.create({ intermediates: true, idempotent: true });
  }
  const sessionDir = new Directory(sessionsRoot, sessionId);
  if (!sessionDir.exists) {
    sessionDir.create({ intermediates: true, idempotent: true });
  }
  return sessionDir;
}

function getSafEntryName(entryUri: string): string {
  try {
    const decoded = decodeURIComponent(entryUri);
    const tail = decoded.split('/').pop() ?? decoded;
    return tail.includes(':') ? tail.split(':').pop() ?? tail : tail;
  } catch {
    return entryUri;
  }
}

async function ensureSafSubdir(parentUri: string, dirName: string): Promise<string> {
  const cacheKey = `${parentUri}::${dirName}`;
  const inflight = safDirPromiseCache.get(cacheKey);
  if (inflight) return inflight;

  const task = (async () => {
    const entries = await StorageAccessFramework.readDirectoryAsync(parentUri);
    const existing = entries.find(
      (entry) => getSafEntryName(entry).toLowerCase() === dirName.toLowerCase()
    );
    if (existing) return existing;
    return await StorageAccessFramework.makeDirectoryAsync(parentUri, dirName);
  })();

  safDirPromiseCache.set(cacheKey, task);
  try {
    return await task;
  } finally {
    safDirPromiseCache.delete(cacheKey);
  }
}

async function ensureSafSessionDir(sdRootUri: string, sessionId: string): Promise<string> {
  const rootName = getSafEntryName(sdRootUri).toLowerCase();
  const appDirUri =
    rootName === APP_FOLDER_NAME.toLowerCase()
      ? sdRootUri
      : await ensureSafSubdir(sdRootUri, APP_FOLDER_NAME);
  const sessionsDirUri = await ensureSafSubdir(appDirUri, SESSIONS_SUBDIR);
  return ensureSafSubdir(sessionsDirUri, sessionId);
}

/**
 * Saves a captured media file to SD Card first (under Collecto/sessions/<sessionId>/)
 * or falls back to Internal Storage (under Collecto/sessions/<sessionId>/).
 */
export async function persistMediaToPreferredStorage(
  sessionId: string,
  sourceUri: string,
  targetFilename: string,
  mimeType: string
): Promise<{ uri: string; storageType: StorageTargetType }> {
  const target = await resolveStorageTarget();

  if (target.type === 'sd_card' && target.sdCardUri) {
    try {
      const base64Data = await readAsStringAsync(sourceUri, {
        encoding: EncodingType.Base64,
      });
      const safSessionDir = await ensureSafSessionDir(target.sdCardUri, sessionId);
      const destUri = await StorageAccessFramework.createFileAsync(
        safSessionDir,
        targetFilename,
        mimeType
      );
      await writeAsStringAsync(destUri, base64Data, {
        encoding: EncodingType.Base64,
      });
      return { uri: destUri, storageType: 'sd_card' };
    } catch (err) {
      console.warn('[storageTargetService] SD card write failed, falling back to internal:', err);
    }
  }

  const sessionDir = ensureInternalSessionDir(sessionId);
  const destFile = new File(sessionDir, targetFilename);
  const srcFile = new File(sourceUri);

  // Already persisted at the exact internal destination path
  if (srcFile.uri === destFile.uri || sourceUri === destFile.uri) {
    return { uri: destFile.uri, storageType: 'internal' };
  }

  try {
    if (srcFile.exists) {
      if (destFile.exists) {
        destFile.delete();
      }
      await srcFile.copy(destFile);
      return { uri: destFile.uri, storageType: 'internal' };
    }
  } catch (err) {
    console.warn('[storageTargetService] Internal copy failed:', err);
  }
  return { uri: sourceUri, storageType: 'internal' };
}

/**
 * Reads binary bytes from either a standard file:// URI or a content:// SAF URI.
 */
export async function readMediaBytes(uri: string): Promise<Uint8Array> {
  if (uri.startsWith('content://')) {
    const b64 = await readAsStringAsync(uri, { encoding: EncodingType.Base64 });
    const binary = globalThis.atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  const file = new File(uri);
  return file.bytes();
}
