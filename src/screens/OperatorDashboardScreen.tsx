import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSession } from '../context/SessionContext';
import { clearOperatorSession } from '../services/authService';
import { clearSavedDeviceRole } from '../services/deviceRoleService';
import {
  createWaitingClient,
  deleteWaitingSession,
  generateSubjectCode,
  listQueueSessions,
  subscribeToQueue,
  updateQueueSession,
} from '../services/queueService';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { SHAPLY_COLORS } from '../theme/shaplyTheme';
import { QueueSessionRecord, RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'OperatorDashboard'>;

const STEP_LABELS: Record<string, string> = {
  waiting: 'Waiting at stand',
  eight_fingers: 'Capturing 8 Fingers...',
  both_thumbs: 'Capturing Both Thumbs...',
  both_hands: 'Capturing Both Hands...',
  left_hand: 'Capturing Left Hand...',
  right_hand: 'Capturing Right Hand...',
  tongue: 'Capturing Tongue...',
  voice: 'Recording Voice...',
  uploading: 'Uploading samples...',
  completed: 'Completed',
};

export const OperatorDashboardScreen: React.FC<Props> = ({ navigation }) => {
  const { collectorId, logout } = useSession();
  const [sessions, setSessions] = useState<QueueSessionRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<'female' | 'male' | 'other'>('female');
  const [phone, setPhone] = useState('');

  const loadSessions = useCallback(async () => {
    try {
      setRefreshing(true);
      const data = await listQueueSessions(collectorId);
      setSessions(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Queue Load Error', msg);
    } finally {
      setRefreshing(false);
    }
  }, [collectorId]);

  useEffect(() => {
    void loadSessions();
    const unsubscribe = subscribeToQueue(() => {
      void loadSessions();
    });
    return unsubscribe;
  }, [loadSessions]);

  const parsedAge = Number(age.trim());
  const cleanPhone = phone.replace(/\D/g, '');
  const canSubmitClient =
    fullName.trim().length >= 2 &&
    Number.isInteger(parsedAge) &&
    parsedAge >= 1 &&
    parsedAge <= 120 &&
    cleanPhone.length >= 10 &&
    Boolean(gender);

  const handleAddClient = async () => {
    if (!fullName.trim()) {
      Alert.alert('Details Required', 'Please enter the client full name.');
      return;
    }
    if (!Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 120) {
      Alert.alert('Details Required', 'Please enter a valid age (1–120).');
      return;
    }
    if (cleanPhone.length < 10) {
      Alert.alert('Details Required', 'Please enter a valid 10-digit mobile number.');
      return;
    }

    try {
      setSubmitting(true);
      await createWaitingClient({
        full_name: fullName.trim(),
        subject_code: generateSubjectCode(),
        age: parsedAge,
        gender,
        phone: cleanPhone,
        created_by: collectorId,
      });

      setShowAddModal(false);
      setFullName('');
      setAge('');
      setPhone('');
      await loadSessions();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Submit Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartWaiting = async (item: QueueSessionRecord) => {
    const alreadyActive = sessions.some((s) => s.status === 'in_progress');
    if (alreadyActive) {
      Alert.alert(
        'Kiosk Busy',
        'A client is already in progress at the kiosk stand. Wait for them to finish first.'
      );
      return;
    }
    try {
      await updateQueueSession(item.id, {
        status: 'in_progress',
        current_step: 'eight_fingers',
      });
      await loadSessions();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Start Failed', msg);
    }
  };

  const handleCancelInProgress = (item: QueueSessionRecord) => {
    Alert.alert(
      'Reset Active Session',
      `Return ${item.full_name} to the waiting queue?`,
      [
        { text: 'Keep Running', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            void updateQueueSession(item.id, {
              status: 'waiting',
              current_step: 'waiting',
            }).then(loadSessions);
          },
        },
      ]
    );
  };

  const handleRemoveWaiting = (item: QueueSessionRecord) => {
    Alert.alert('Remove Client', `Remove ${item.full_name} from the waiting queue?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void deleteWaitingSession(item.id).then(loadSessions);
        },
      },
    ]);
  };

  const handleSignOut = async () => {
    await clearOperatorSession();
    logout();
    navigation.replace('Auth');
  };

  const handleSwitchRole = async () => {
    await clearSavedDeviceRole();
    navigation.replace('RoleSelect');
  };

  const waiting = sessions.filter((s) => s.status === 'waiting');
  const inProgress = sessions.filter((s) => s.status === 'in_progress');
  const completed = sessions.filter((s) => s.status === 'completed');

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void loadSessions()} />
        }
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.eyebrow}>HELLO {String(collectorId ?? 'OPERATOR').toUpperCase()}</Text>
            <Text style={styles.title}>Operator Console</Text>
          </View>
          <View style={styles.headerPills}>
            <View style={styles.statPill}>
              <Text style={styles.statPillGold}>{waiting.length}</Text>
              <Text style={styles.statPillLabel}>wait</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statPillGreen}>{completed.length}</Text>
              <Text style={styles.statPillLabel}>done</Text>
            </View>
            <TouchableOpacity style={styles.switchBtn} onPress={() => void handleSwitchRole()}>
              <Text style={styles.switchBtnText}>Role</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.switchBtn} onPress={() => void handleSignOut()}>
              <Text style={styles.switchBtnText}>Out</Text>
            </TouchableOpacity>
          </View>
        </View>

        {!isSupabaseConfigured() && (
          <View style={styles.warnBanner}>
            <Text style={styles.warnText}>
              Local Mode: Configure Supabase keys in .env for live two-phone sync.
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.addBtn}
          activeOpacity={0.85}
          onPress={() => setShowAddModal(true)}
        >
          <Text style={styles.addBtnText}>+ Add New Client</Text>
        </TouchableOpacity>

        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitleViolet}>LIVE AT KIOSK ({inProgress.length})</Text>
          {inProgress.length > 0 && (
            <View style={styles.onlinePill}>
              <View style={styles.onlineDot} />
              <Text style={styles.onlineText}>active</Text>
            </View>
          )}
        </View>

        {inProgress.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No client currently at the stand.</Text>
          </View>
        ) : (
          inProgress.map((item) => (
            <View key={item.id} style={[styles.card, styles.inProgressCard]}>
              <View style={styles.cardHeader}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarLetter}>
                    {item.full_name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.cardBody}>
                  <Text style={styles.clientName}>{item.full_name}</Text>
                  <Text style={styles.clientMeta}>
                    {item.subject_code} • {STEP_LABELS[item.current_step ?? 'eight_fingers'] ?? item.current_step}
                  </Text>
                </View>
                <View style={styles.waitingActions}>
                  <View style={styles.onlinePill}>
                    <View style={styles.onlineDot} />
                    <Text style={styles.onlineText}>live</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.removeBtn}
                    onPress={() => handleCancelInProgress(item)}
                  >
                    <Text style={styles.removeBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))
        )}

        <Text style={styles.sectionTitle}>WAITING QUEUE ({waiting.length})</Text>
        {waiting.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              Queue is empty. Tap + Add New Client to register a participant.
            </Text>
          </View>
        ) : (
          waiting.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.avatarCircleMuted}>
                  <Text style={styles.avatarLetterMuted}>
                    {item.full_name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.cardBody}>
                  <Text style={styles.clientName}>{item.full_name}</Text>
                  <Text style={styles.clientMeta}>
                    {item.subject_code}
                    {item.age ? ` • ${item.age}y` : ''}
                    {item.gender ? ` • ${item.gender}` : ''}
                  </Text>
                </View>
                <View style={styles.waitingActions}>
                  <TouchableOpacity
                    style={styles.startBtn}
                    onPress={() => void handleStartWaiting(item)}
                  >
                    <Text style={styles.startBtnText}>START</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.removeBtn}
                    onPress={() => handleRemoveWaiting(item)}
                  >
                    <Text style={styles.removeBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))
        )}

        <Text style={styles.sectionTitle}>COMPLETED ({completed.length})</Text>
        {completed.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No completed sessions yet.</Text>
          </View>
        ) : (
          completed.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardBody}>
                  <Text style={styles.clientName}>{item.full_name}</Text>
                  <Text style={styles.clientMeta}>{item.subject_code}</Text>
                </View>
                <View style={styles.syncedPill}>
                  <Text style={styles.syncedBadge}>SYNCED</Text>
                </View>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={showAddModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalEyebrow}>NEW PARTICIPANT</Text>
            <Text style={styles.modalTitle}>Register Client</Text>

            <Text style={styles.label}>Full Name *</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="e.g. Rahul Sharma"
              placeholderTextColor={SHAPLY_COLORS.textMuted}
            />

            <View style={styles.row}>
              <View style={styles.half}>
                <Text style={styles.label}>Age *</Text>
                <TextInput
                  style={styles.input}
                  value={age}
                  onChangeText={setAge}
                  keyboardType="number-pad"
                  placeholder="32"
                  placeholderTextColor={SHAPLY_COLORS.textMuted}
                />
              </View>
              <View style={styles.half}>
                <Text style={styles.label}>Mobile No. *</Text>
                <TextInput
                  style={styles.input}
                  value={phone}
                  onChangeText={(t) => setPhone(t.replace(/[^0-9]/g, '').slice(0, 10))}
                  keyboardType="number-pad"
                  maxLength={10}
                  placeholder="10-digit number"
                  placeholderTextColor={SHAPLY_COLORS.textMuted}
                />
              </View>
            </View>

            <Text style={styles.label}>Gender *</Text>
            <View style={styles.genderRow}>
              {(['female', 'male', 'other'] as const).map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[styles.genderChip, gender === g && styles.genderChipActive]}
                  onPress={() => setGender(g)}
                >
                  <Text
                    style={[styles.genderText, gender === g && styles.genderTextActive]}
                  >
                    {g.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowAddModal(false)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitBtn, (!canSubmitClient || submitting) && styles.submitBtnDisabled]}
                disabled={submitting}
                onPress={() => void handleAddClient()}
              >
                <Text style={styles.submitText}>
                  {submitting ? 'Adding...' : 'Add to Queue'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: SHAPLY_COLORS.bg },
  content: { padding: 18, paddingBottom: 40 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  eyebrow: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: { color: SHAPLY_COLORS.textPrimary, fontSize: 25, fontWeight: '800' },
  headerPills: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SHAPLY_COLORS.surface,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 4,
  },
  statPillGold: { color: SHAPLY_COLORS.gold, fontSize: 12, fontWeight: '800' },
  statPillGreen: { color: SHAPLY_COLORS.green, fontSize: 12, fontWeight: '800' },
  statPillLabel: { color: SHAPLY_COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  switchBtn: {
    backgroundColor: SHAPLY_COLORS.surface,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
  },
  switchBtnText: { color: SHAPLY_COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  warnBanner: {
    backgroundColor: SHAPLY_COLORS.goldBg,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.gold,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  warnText: { color: SHAPLY_COLORS.gold, fontSize: 12, lineHeight: 17 },
  addBtn: {
    backgroundColor: SHAPLY_COLORS.primary,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 22,
  },
  addBtnText: { color: SHAPLY_COLORS.primaryText, fontSize: 16, fontWeight: '800' },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitleViolet: {
    color: SHAPLY_COLORS.violet,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  sectionTitle: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 14,
    marginBottom: 10,
  },
  emptyCard: {
    backgroundColor: SHAPLY_COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.borderSubtle,
    marginBottom: 8,
  },
  emptyText: { color: SHAPLY_COLORS.textMuted, fontSize: 13 },
  card: {
    backgroundColor: SHAPLY_COLORS.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
    marginBottom: 10,
  },
  inProgressCard: { borderColor: SHAPLY_COLORS.coralBorder, borderWidth: 1.5 },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: SHAPLY_COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarLetter: { color: SHAPLY_COLORS.primaryText, fontSize: 18, fontWeight: '800' },
  avatarCircleMuted: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: SHAPLY_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarLetterMuted: { color: SHAPLY_COLORS.textPrimary, fontSize: 16, fontWeight: '700' },
  cardBody: { flex: 1 },
  clientName: { color: SHAPLY_COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  clientMeta: { color: SHAPLY_COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SHAPLY_COLORS.greenBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 5,
  },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: SHAPLY_COLORS.green },
  onlineText: { color: SHAPLY_COLORS.green, fontSize: 11, fontWeight: '700' },
  syncedPill: {
    backgroundColor: SHAPLY_COLORS.greenBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  syncedBadge: { color: SHAPLY_COLORS.green, fontSize: 11, fontWeight: '800' },
  waitingActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  startBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: SHAPLY_COLORS.primary,
  },
  startBtnText: { color: SHAPLY_COLORS.primaryText, fontSize: 12, fontWeight: '800' },
  removeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: SHAPLY_COLORS.dangerBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeBtnText: { color: SHAPLY_COLORS.danger, fontSize: 13, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    padding: 18,
  },
  modalSheet: {
    backgroundColor: SHAPLY_COLORS.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
  },
  modalEyebrow: {
    color: SHAPLY_COLORS.violet,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  modalTitle: {
    color: SHAPLY_COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 12,
  },
  label: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 5,
    marginTop: 8,
  },
  input: {
    backgroundColor: SHAPLY_COLORS.surfaceInner,
    color: SHAPLY_COLORS.textPrimary,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  genderRow: {
    flexDirection: 'row',
    backgroundColor: SHAPLY_COLORS.surfaceInner,
    borderRadius: 999,
    padding: 3,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
    marginTop: 4,
  },
  genderChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: 'center',
  },
  genderChipActive: { backgroundColor: SHAPLY_COLORS.violet },
  genderText: { color: SHAPLY_COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  genderTextActive: { color: SHAPLY_COLORS.primaryText, fontWeight: '800' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
    backgroundColor: SHAPLY_COLORS.surfaceElevated,
    alignItems: 'center',
  },
  cancelText: { color: SHAPLY_COLORS.textPrimary, fontWeight: '700' },
  submitBtn: {
    flex: 2,
    backgroundColor: SHAPLY_COLORS.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitBtnDisabled: { opacity: 0.5 },
  submitText: { color: SHAPLY_COLORS.primaryText, fontWeight: '800', fontSize: 15 },
});
