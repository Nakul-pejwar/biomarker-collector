import { File, Paths } from 'expo-file-system';
import { DeviceRole } from '../types/session';

const ROLE_FILE_NAME = 'device_role.json';

function getRoleFile(): File {
  return new File(Paths.document, ROLE_FILE_NAME);
}

export async function getSavedDeviceRole(): Promise<DeviceRole | null> {
  try {
    const file = getRoleFile();
    if (!file.exists) return null;
    const raw = await file.text();
    const parsed = JSON.parse(raw) as { role?: DeviceRole };
    if (parsed.role === 'operator' || parsed.role === 'kiosk') {
      return parsed.role;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveDeviceRole(role: DeviceRole): Promise<void> {
  const file = getRoleFile();
  file.write(JSON.stringify({ role, updatedAt: new Date().toISOString() }));
}

export async function clearSavedDeviceRole(): Promise<void> {
  try {
    const file = getRoleFile();
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore cleanup errors
  }
}
