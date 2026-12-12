import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSession } from '../context/SessionContext';
import { RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'HomeDashboard'>;

export const HomeDashboardScreen: React.FC<Props> = ({ navigation }) => {
  const {
    collectorId,
    pendingSessions,
    isSyncing,
    syncPendingSessions,
    logout,
  } = useSession();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Active Collector</Text>
          <Text style={styles.collectorName}>{collectorId ?? 'Unknown'}</Text>
        </View>
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={() => {
            logout();
            navigation.replace('Auth');
          }}
        >
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Offline Upload Queue</Text>
        <Text style={styles.queueCount}>{pendingSessions.length}</Text>
        <Text style={styles.cardSub}>
          Sessions saved locally awaiting cloud sync
        </Text>

        <TouchableOpacity
          style={[
            styles.secondaryBtn,
            (pendingSessions.length === 0 || isSyncing) && styles.disabledBtn,
          ]}
          disabled={pendingSessions.length === 0 || isSyncing}
          onPress={() => void syncPendingSessions()}
        >
          {isSyncing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.secondaryBtnText}>Sync Queued Sessions</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.pipelineCard}>
        <Text style={styles.pipelineTitle}>4-Gate Capture Pipeline</Text>
        <Text style={styles.pipelineItem}>1. Left Hand Nails (5 fingertips)</Text>
        <Text style={styles.pipelineItem}>2. Right Hand Nails (5 fingertips)</Text>
        <Text style={styles.pipelineItem}>3. Tongue Surface (jawOpen + lighting)</Text>
        <Text style={styles.pipelineItem}>4. Voice Sample (ambient check + WAV)</Text>
      </View>

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={() => navigation.navigate('ParticipantSetup')}
      >
        <Text style={styles.primaryBtnText}>Start New Collection Session</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#020617',
    padding: 20,
    gap: 18,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  greeting: { color: '#94A3B8', fontSize: 12 },
  collectorName: { color: '#F8FAFC', fontSize: 20, fontWeight: '800' },
  logoutBtn: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  logoutText: { color: '#E2E8F0', fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  cardTitle: { color: '#CBD5E1', fontSize: 14, fontWeight: '600' },
  queueCount: { color: '#38BDF8', fontSize: 40, fontWeight: '800', marginVertical: 4 },
  cardSub: { color: '#94A3B8', fontSize: 13, marginBottom: 14 },
  secondaryBtn: {
    backgroundColor: '#0284C7',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#FFFFFF', fontWeight: '700' },
  disabledBtn: { opacity: 0.45 },
  pipelineCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 6,
  },
  pipelineTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  pipelineItem: { color: '#94A3B8', fontSize: 13 },
  primaryBtn: {
    marginTop: 'auto',
    backgroundColor: '#16A34A',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
