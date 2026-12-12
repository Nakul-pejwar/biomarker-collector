import { File, Paths } from 'expo-file-system';
import { OPERATOR_ACCOUNTS, OperatorAccount } from '../config/operators';
import { getSupabaseClient } from './supabaseClient';

const SESSION_FILE = 'operator_session.json';

function getSessionFile(): File {
  return new File(Paths.document, SESSION_FILE);
}

export interface AuthResult {
  ok: boolean;
  operator?: OperatorAccount;
  error?: string;
}

export async function verifyOperatorCredentials(
  rawOperatorId: string,
  rawPin: string
): Promise<AuthResult> {
  const operatorId = rawOperatorId.trim().toLowerCase();
  const pin = rawPin.trim();

  if (!operatorId || !/^\d{6}$/.test(pin)) {
    return {
      ok: false,
      error: 'Enter a valid Operator ID and 6-digit Access PIN.',
    };
  }

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('operators')
        .select('operator_id, display_name, access_pin, is_active')
        .eq('operator_id', operatorId)
        .maybeSingle();

      if (!error && data) {
        const record = data as OperatorAccount;
        if (!record.is_active) {
          return { ok: false, error: 'This Operator ID has been deactivated.' };
        }
        if (record.access_pin !== pin) {
          return { ok: false, error: 'Invalid Operator ID or Access PIN.' };
        }
        return { ok: true, operator: record };
      }
      // If table not yet created in Supabase, fall through to local accounts
    } catch {
      // Network offline -> fall back to local operator list
    }
  }

  const localMatch = OPERATOR_ACCOUNTS.find(
    (op) => op.operator_id.toLowerCase() === operatorId
  );
  if (!localMatch || !localMatch.is_active || localMatch.access_pin !== pin) {
    return { ok: false, error: 'Invalid Operator ID or Access PIN.' };
  }

  return { ok: true, operator: localMatch };
}

export async function saveOperatorSession(operatorId: string): Promise<void> {
  const file = getSessionFile();
  file.write(JSON.stringify({ operatorId, signedInAt: new Date().toISOString() }));
}

export async function getSavedOperatorSession(): Promise<string | null> {
  try {
    const file = getSessionFile();
    if (!file.exists) return null;
    const raw = await file.text();
    const parsed = JSON.parse(raw) as { operatorId?: string };
    return parsed.operatorId ?? null;
  } catch {
    return null;
  }
}

export async function clearOperatorSession(): Promise<void> {
  try {
    const file = getSessionFile();
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore cleanup errors
  }
}
