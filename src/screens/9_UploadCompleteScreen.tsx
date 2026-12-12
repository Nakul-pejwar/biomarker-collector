import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSession } from '../context/SessionContext';
import { RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'UploadComplete'>;

export const UploadCompleteScreen: React.FC<Props> = ({ navigation }) => {
  const { syncPendingSessions, clearActiveSession } = useSession();
  const [syncResult, setSyncResult] = useState<{
    uploaded: number;
    failed: number;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const result = await syncPendingSessions();
      if (mounted) {
        setSyncResult(result);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [syncPendingSessions]);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        {syncResult === null ? (
          <>
            <ActivityIndicator size="large" color="#38BDF8" />
            <Text style={styles.title}>Syncing Session Bundle...</Text>
            <Text style={styles.subtitle}>
              Uploading 3 JPGs + 1 WAV + Metadata JSON
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.checkMark}>✓</Text>
            <Text style={styles.title}>
              {syncResult.failed === 0 ? 'Session Saved & Synced' : 'Saved Offline'}
            </Text>
            <Text style={styles.subtitle}>
              Uploaded: {syncResult.uploaded} • Pending retry: {syncResult.failed}
            </Text>
          </>
        )}
      </View>

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={() => {
          clearActiveSession();
          navigation.replace('ParticipantSetup');
        }}
      >
        <Text style={styles.primaryBtnText}>Next Participant</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.secondaryBtn}
        onPress={() => {
          clearActiveSession();
          navigation.popToTop();
        }}
      >
        <Text style={styles.secondaryBtnText}>Back to Dashboard</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#020617',
    padding: 24,
    justifyContent: 'center',
    gap: 14,
  },
  card: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 12,
    gap: 10,
  },
  checkMark: { color: '#22C55E', fontSize: 44, fontWeight: '800' },
  title: { color: '#F8FAFC', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#94A3B8', fontSize: 14, textAlign: 'center' },
  primaryBtn: {
    backgroundColor: '#16A34A',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: '#1E293B',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#E2E8F0', fontSize: 15, fontWeight: '600' },
});
