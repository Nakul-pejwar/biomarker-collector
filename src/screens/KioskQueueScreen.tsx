import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AudioModule } from 'expo-audio';
import { Camera } from 'react-native-vision-camera';
import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSession } from '../context/SessionContext';
import { clearOperatorSession } from '../services/authService';
import { clearSavedDeviceRole } from '../services/deviceRoleService';
import {
  listCompletedOfflineSessionIds,
  listPendingKioskSessions,
  syncPendingKioskSessions,
} from '../services/kioskOfflineQueueService';
import { listQueueSessions, subscribeToQueue } from '../services/queueService';
import {
  clearSdCardUri,
  pickSdCardDirectory,
  resolveStorageTarget,
} from '../services/storageTargetService';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { SHAPLY_COLORS } from '../theme/shaplyTheme';
import { QueueSessionRecord, RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'KioskQueue'>;

export const KioskQueueScreen: React.FC<Props> = ({ navigation }) => {
  const { logout } = useSession();
  const isFocused = useIsFocused();
  const [waitingClients, setWaitingClients] = useState<QueueSessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [missingPerms, setMissingPerms] = useState<string[]>([]);
  const [storageLabel, setStorageLabel] = useState<string>('Internal');
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [syncing, setSyncing] = useState<boolean>(false);
  const launchedSessionIdRef = useRef<string | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      setRefreshing(true);
      const [all, completedOfflineIds] = await Promise.all([
        listQueueSessions(),
        listCompletedOfflineSessionIds(),
      ]);
      setWaitingClients(
        all.filter((s) => s.status === 'waiting' && !completedOfflineIds.has(s.id))
      );

      const activeClient = all.find(
        (s) => s.status === 'in_progress' && !completedOfflineIds.has(s.id)
      );
      if (
        isFocused &&
        activeClient &&
        launchedSessionIdRef.current !== activeClient.id
      ) {
        launchedSessionIdRef.current = activeClient.id;
        navigation.navigate('KioskCapture', {
          queueSession: activeClient,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Queue Error', msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isFocused, navigation]);

  const checkPermissions = useCallback(async () => {
    const missing: string[] = [];
    if (Camera.getCameraPermissionStatus() !== 'granted') {
      missing.push('Camera');
    }
    const mic = await AudioModule.getRecordingPermissionsAsync();
    if (!mic.granted) {
      missing.push('Microphone');
    }
    setMissingPerms(missing);
  }, []);

  const requestMissingPermissions = async () => {
    const cam = await Camera.requestCameraPermission();
    const mic = await AudioModule.requestRecordingPermissionsAsync();
    if (cam !== 'granted' || !mic.granted) {
      void Linking.openSettings();
    }
    await checkPermissions();
  };

  const refreshStorageAndSync = useCallback(async () => {
    const target = await resolveStorageTarget();
    setStorageLabel(target.label);
    const pending = await listPendingKioskSessions();
    setPendingSyncCount(pending.length);
    if (pending.length > 0 && isSupabaseConfigured()) {
      setSyncing(true);
      try {
        await syncPendingKioskSessions();
        const remaining = await listPendingKioskSessions();
        setPendingSyncCount(remaining.length);
      } finally {
        setSyncing(false);
      }
    }
  }, []);

  const handleChooseStorage = () => {
    Alert.alert(
      'Storage Location',
      `Active: ${storageLabel}. Prefer SD Card first, falling back to Internal Storage if absent.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Use Internal Only',
          onPress: () => {
            void clearSdCardUri().then(refreshStorageAndSync);
          },
        },
        {
          text: 'Select SD Card Folder',
          onPress: () => {
            void pickSdCardDirectory().then(refreshStorageAndSync);
          },
        },
      ]
    );
  };

  useEffect(() => {
    if (isFocused) {
      void checkPermissions();
      void refreshStorageAndSync();
      launchedSessionIdRef.current = null;
      void loadQueue();
    }
  }, [checkPermissions, isFocused, loadQueue, refreshStorageAndSync]);

  useEffect(() => {
    const unsubscribe = subscribeToQueue(() => {
      void loadQueue();
    });
    return unsubscribe;
  }, [loadQueue]);

  const handleSignOut = async () => {
    await clearOperatorSession();
    logout();
    navigation.replace('Auth');
  };

  const handleSwitchRole = async () => {
    await clearSavedDeviceRole();
    navigation.replace('RoleSelect');
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>MOUNTED STAND</Text>
          <Text style={styles.title}>Waiting Queue</Text>
        </View>
        <View style={styles.headerRight}>
          <View style={styles.onlinePill}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineText}>ready</Text>
          </View>
          <TouchableOpacity style={styles.switchBtn} onPress={() => void handleSwitchRole()}>
            <Text style={styles.switchText}>Role</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.switchBtn} onPress={() => void handleSignOut()}>
            <Text style={styles.switchText}>Out</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.storageRow}>
        <TouchableOpacity style={styles.storagePill} onPress={handleChooseStorage}>
          <Text style={styles.storagePillText}>Storage: {storageLabel} (Tap to set SD)</Text>
        </TouchableOpacity>
        {pendingSyncCount > 0 && (
          <TouchableOpacity
            style={styles.syncPill}
            disabled={syncing}
            onPress={() => void refreshStorageAndSync()}
          >
            <Text style={styles.syncPillText}>
              {syncing ? 'Syncing...' : `Sync Pending (${pendingSyncCount})`}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {missingPerms.length > 0 && (
        <TouchableOpacity
          style={styles.permBanner}
          onPress={() => void requestMissingPermissions()}
        >
          <Text style={styles.permText}>
            Missing permissions: {missingPerms.join(', ')}. Tap here to grant before leaving on stand.
          </Text>
        </TouchableOpacity>
      )}

      {!isSupabaseConfigured() && (
        <View style={styles.warnBanner}>
          <Text style={styles.warnText}>
            Local Mode: Configure Supabase keys in .env to receive clients from the
            Operator phone.
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={SHAPLY_COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={waitingClients}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void loadQueue()} />
          }
          contentContainerStyle={
            waitingClients.length === 0 ? styles.emptyContainer : styles.listContent
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyEyebrow}>STANDBY MODE</Text>
              <Text style={styles.emptyTitle}>Waiting for Operator</Text>
              <Text style={styles.emptySubtitle}>
                Client names added by the operator appear here. Capture starts
                automatically when the operator taps Start.
              </Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <View style={styles.clientCard}>
              <View style={styles.indexCircle}>
                <Text style={styles.queueIndex}>{index + 1}</Text>
              </View>
              <Text style={styles.clientName}>{item.full_name}</Text>
            </View>
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: SHAPLY_COLORS.bg, padding: 20 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  eyebrow: {
    color: SHAPLY_COLORS.violet,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: { color: SHAPLY_COLORS.textPrimary, fontSize: 26, fontWeight: '800', marginTop: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SHAPLY_COLORS.greenBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    gap: 5,
  },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: SHAPLY_COLORS.green },
  onlineText: { color: SHAPLY_COLORS.green, fontSize: 12, fontWeight: '700' },
  switchBtn: {
    backgroundColor: SHAPLY_COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
  },
  switchText: { color: SHAPLY_COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  storageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  storagePill: {
    backgroundColor: SHAPLY_COLORS.surface,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  storagePillText: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  syncPill: {
    backgroundColor: SHAPLY_COLORS.primary,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  syncPillText: {
    color: SHAPLY_COLORS.primaryText,
    fontSize: 12,
    fontWeight: '800',
  },
  permBanner: {
    backgroundColor: SHAPLY_COLORS.dangerBg,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.danger,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  permText: { color: '#FECACA', fontSize: 13, fontWeight: '700' },
  warnBanner: {
    backgroundColor: SHAPLY_COLORS.goldBg,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.gold,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  warnText: { color: SHAPLY_COLORS.gold, fontSize: 12, lineHeight: 17 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingBottom: 24 },
  emptyContainer: { flexGrow: 1, justifyContent: 'center' },
  emptyBox: {
    backgroundColor: SHAPLY_COLORS.surface,
    borderRadius: 22,
    padding: 28,
    borderWidth: 1.5,
    borderColor: SHAPLY_COLORS.border,
    alignItems: 'center',
  },
  emptyEyebrow: {
    color: SHAPLY_COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: 6,
  },
  emptyTitle: { color: SHAPLY_COLORS.textPrimary, fontSize: 22, fontWeight: '800', marginBottom: 8 },
  emptySubtitle: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  clientCard: {
    backgroundColor: SHAPLY_COLORS.surface,
    borderRadius: 18,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  indexCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: SHAPLY_COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  queueIndex: { color: SHAPLY_COLORS.primaryText, fontSize: 18, fontWeight: '800' },
  clientName: { color: SHAPLY_COLORS.textPrimary, fontSize: 22, fontWeight: '800', flex: 1 },
});
