import {
  QueueSessionRecord,
  QueueSessionStatus,
  QueueStep,
} from '../types/session';
import { getSupabaseClient } from './supabaseClient';

export interface CreateQueueClientInput {
  full_name: string;
  subject_code: string;
  age?: number | null;
  gender?: string | null;
  phone?: string | null;
  notes?: string | null;
  created_by?: string | null;
}

// Local in-memory fallback when EXPO_PUBLIC_SUPABASE_URL / ANON_KEY are not set
let localQueueStore: QueueSessionRecord[] = [];
const localListeners = new Set<() => void>();

function notifyLocalListeners(): void {
  localListeners.forEach((cb) => cb());
}

export function generateSubjectCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `SUBJ_${num}`;
}

export async function createWaitingClient(
  input: CreateQueueClientInput
): Promise<QueueSessionRecord> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const record: QueueSessionRecord = {
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      subject_code: input.subject_code,
      full_name: input.full_name.trim(),
      age: input.age ?? null,
      gender: input.gender ?? null,
      phone: input.phone ?? null,
      notes: input.notes ?? null,
      status: 'waiting',
      current_step: 'waiting',
      created_by: input.created_by ?? null,
      created_at: new Date().toISOString(),
    };
    localQueueStore = [record, ...localQueueStore];
    notifyLocalListeners();
    return record;
  }

  const { data, error } = await supabase
    .from('collection_sessions')
    .insert({
      subject_code: input.subject_code,
      full_name: input.full_name.trim(),
      age: input.age ?? null,
      gender: input.gender ?? null,
      phone: input.phone ?? null,
      notes: input.notes ?? null,
      status: 'waiting',
      current_step: 'waiting',
      created_by: input.created_by ?? null,
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to add client to queue: ${error.message}`);
  }
  return data as QueueSessionRecord;
}

export async function listQueueSessions(
  createdBy?: string | null
): Promise<QueueSessionRecord[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const filtered = createdBy
      ? localQueueStore.filter((s) => s.created_by === createdBy)
      : localQueueStore;
    return [...filtered].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  }

  let query = supabase
    .from('collection_sessions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (createdBy) {
    query = query.eq('created_by', createdBy);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to load queue: ${error.message}`);
  }
  return (data ?? []) as QueueSessionRecord[];
}

export async function updateQueueSession(
  id: string,
  patch: Partial<{
    status: QueueSessionStatus;
    current_step: QueueStep;
    assigned_kiosk_id: string | null;
    both_hands_path: string | null;
    thumbs_path: string | null;
    left_hand_path: string | null;
    right_hand_path: string | null;
    tongue_path: string | null;
    voice_path: string | null;
    capture_video_path: string | null;
    quality_report: Record<string, unknown>;
    completed_at: string | null;
  }>
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    localQueueStore = localQueueStore.map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    notifyLocalListeners();
    return;
  }

  const { error } = await supabase
    .from('collection_sessions')
    .update(patch)
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to update session: ${error.message}`);
  }
}

export async function deleteWaitingSession(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    localQueueStore = localQueueStore.filter((item) => item.id !== id);
    notifyLocalListeners();
    return;
  }

  const { error } = await supabase
    .from('collection_sessions')
    .delete()
    .eq('id', id)
    .eq('status', 'waiting');

  if (error) {
    throw new Error(`Failed to remove client: ${error.message}`);
  }
}

export function subscribeToQueue(onChange: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) {
    localListeners.add(onChange);
    return () => {
      localListeners.delete(onChange);
    };
  }

  const channelName = `kiosk-queue-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'collection_sessions',
      },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
