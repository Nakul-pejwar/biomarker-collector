import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { File } from 'expo-file-system';
import { CollectionSession } from '../types/session';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  process.env.EXPO_PUBLIC_SUPABASE_KEY ??
  '';
const STORAGE_BUCKET = 'biomarker-captures';

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

export async function uploadMediaFile(
  localUri: string,
  remotePath: string,
  contentType: string
): Promise<string> {
  if (!isSupabaseConfigured()) {
    // Local offline/demo fallback when cloud credentials are not yet configured
    return `local-mock://${STORAGE_BUCKET}/${remotePath}`;
  }

  const file = new File(localUri);
  const bytes = await file.bytes();

  const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${remotePath}`;
  const response = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: bytes as unknown as BodyInit,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Storage upload failed (${response.status}): ${errText}`);
  }

  return `${STORAGE_BUCKET}/${remotePath}`;
}

export async function upsertSessionMetadata(session: CollectionSession): Promise<void> {
  if (!isSupabaseConfigured()) {
    return;
  }

  const response = await fetch(`${SUPABASE_URL}/rest/v1/collection_sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({
      subject_code: session.subjectId,
      full_name: session.subjectId,
      status: 'completed',
      current_step: 'completed',
      left_hand_path: session.leftHand?.remotePath ?? null,
      right_hand_path: session.rightHand?.remotePath ?? null,
      tongue_path: session.tongue?.remotePath ?? null,
      voice_path: session.voice?.remotePath ?? null,
      quality_report: {
        leftHand: session.leftHand?.metrics,
        rightHand: session.rightHand?.metrics,
        tongue: session.tongue?.metrics,
        voice: session.voice?.metrics,
      },
      created_by: session.collectorId,
      created_at: session.createdAt,
      completed_at: new Date().toISOString(),
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Metadata upsert failed (${response.status}): ${errText}`);
  }
}
