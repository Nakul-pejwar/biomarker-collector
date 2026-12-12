import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSession } from '../context/SessionContext';
import { CaptureMode, ParticipantDemographics, RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'ParticipantSetup'>;

export const ParticipantSetupScreen: React.FC<Props> = ({ navigation }) => {
  const { startNewSession, refreshThresholds } = useSession();

  const [subjectId, setSubjectId] = useState(`SUBJ_${Date.now().toString().slice(-5)}`);
  const [ageText, setAgeText] = useState('');
  const [sex, setSex] = useState<ParticipantDemographics['sex']>('prefer_not_to_say');
  const [mode, setMode] = useState<CaptureMode>('self');
  const [consentGiven, setConsentGiven] = useState(true);
  const [isStarting, setIsStarting] = useState(false);

  const canBegin = subjectId.trim().length >= 3 && consentGiven && !isStarting;

  const handleBegin = async () => {
    if (!canBegin) return;
    setIsStarting(true);
    try {
      await refreshThresholds();
      startNewSession({
        subjectId,
        mode,
        demographics: {
          age: ageText ? Number(ageText) : undefined,
          sex,
          consentGiven,
        },
      });
      navigation.navigate('LeftHand');
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Participant Setup</Text>
      <Text style={styles.subtitle}>
        Configure subject metadata and capture workflow mode
      </Text>

      <Text style={styles.label}>Subject ID</Text>
      <TextInput
        style={styles.input}
        value={subjectId}
        onChangeText={setSubjectId}
        placeholder="Unique Subject ID"
        placeholderTextColor="#64748B"
      />

      <Text style={styles.label}>Age (Optional)</Text>
      <TextInput
        style={styles.input}
        value={ageText}
        onChangeText={setAgeText}
        placeholder="e.g. 34"
        placeholderTextColor="#64748B"
        keyboardType="number-pad"
      />

      <Text style={styles.label}>Sex</Text>
      <View style={styles.chipRow}>
        {(['female', 'male', 'other', 'prefer_not_to_say'] as const).map((option) => (
          <TouchableOpacity
            key={option}
            style={[styles.chip, sex === option && styles.chipActive]}
            onPress={() => setSex(option)}
          >
            <Text style={styles.chipText}>{option.replaceAll('_', ' ')}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Capture Mode</Text>
      <View style={styles.modeRow}>
        <TouchableOpacity
          style={[styles.modeCard, mode === 'self' && styles.modeCardActive]}
          onPress={() => setMode('self')}
        >
          <Text style={styles.modeTitle}>Self-Capture</Text>
          <Text style={styles.modeDesc}>
            3s hand timer + Front camera for tongue
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.modeCard, mode === 'operator' && styles.modeCardActive]}
          onPress={() => setMode('operator')}
        >
          <Text style={styles.modeTitle}>Operator Mode</Text>
          <Text style={styles.modeDesc}>
            Rear camera + steady torch for field worker
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.consentRow}>
        <Switch
          value={consentGiven}
          onValueChange={setConsentGiven}
          trackColor={{ false: '#334155', true: '#16A34A' }}
        />
        <Text style={styles.consentText}>
          Participant informed consent signed for nail, tongue, and voice capture
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.primaryBtn, !canBegin && styles.disabledBtn]}
        disabled={!canBegin}
        onPress={() => void handleBegin()}
      >
        <Text style={styles.primaryBtnText}>
          {isStarting ? 'Loading Thresholds...' : 'Begin Step 1: Left Hand'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' },
  content: { padding: 20, gap: 12 },
  title: { color: '#F8FAFC', fontSize: 24, fontWeight: '800' },
  subtitle: { color: '#94A3B8', fontSize: 13, marginBottom: 8 },
  label: { color: '#CBD5E1', fontSize: 13, fontWeight: '600' },
  input: {
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  chipActive: {
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  chipText: { color: '#E2E8F0', fontSize: 12, textTransform: 'capitalize' },
  modeRow: { flexDirection: 'row', gap: 10 },
  modeCard: {
    flex: 1,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    padding: 12,
  },
  modeCardActive: {
    borderColor: '#22C55E',
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
  },
  modeTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '700', marginBottom: 4 },
  modeDesc: { color: '#94A3B8', fontSize: 12 },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 8,
  },
  consentText: { flex: 1, color: '#CBD5E1', fontSize: 13 },
  primaryBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  disabledBtn: { opacity: 0.45 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
