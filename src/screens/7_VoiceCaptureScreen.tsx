import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AudioWaveformMeter } from '../components/AudioWaveformMeter';
import { QualityStatusPill } from '../components/QualityStatusPill';
import { useSession } from '../context/SessionContext';
import { useVoiceValidator } from '../hooks/useVoiceValidator';
import { persistSessionMedia } from '../services/localQueueService';
import { RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'VoiceCapture'>;

export const VoiceCaptureScreen: React.FC<Props> = ({ navigation }) => {
  const { activeSession, thresholds, setModalityAsset } = useSession();
  const voice = useVoiceValidator(thresholds.voice);

  const handleSaveAndContinue = async () => {
    if (!activeSession || !voice.recordedUri) return;
    const persistedUri = await persistSessionMedia(
      activeSession.sessionId,
      voice.recordedUri,
      'voice.wav'
    );
    setModalityAsset('voice', {
      localUri: persistedUri,
      metrics: voice.latestMetrics,
    });
    navigation.navigate('SessionReview');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Voice Biomarker Capture</Text>
      <Text style={styles.subtitle}>
        Step A: 1.5s Silent Room Check • Step B: Sustain &ldquo;Ahhh&rdquo; for{' '}
        {thresholds.voice.targetRecordDurationSec}s
      </Text>

      <QualityStatusPill checks={voice.checks} />

      <AudioWaveformMeter
        currentDbfs={voice.currentDbfs}
        ambientLimitDbfs={thresholds.voice.maxAmbientNoiseDbfs}
        clippingLimitDbfs={thresholds.voice.maxPeakDbfs}
      />

      <View style={styles.statusBox}>
        <Text style={styles.statusLabel}>Current Phase: {voice.phase.replaceAll('_', ' ')}</Text>
        <Text style={styles.statusDetail}>
          Elapsed: {voice.elapsedSec.toFixed(1)}s • Active Speech:{' '}
          {voice.activeSpeechSec.toFixed(1)}s
        </Text>
        {voice.phase === 'ambient_failed' && (
          <Text style={styles.errorText}>
            Room is too noisy ({voice.ambientNoiseDbfs} dBFS). Move to a quieter room.
          </Text>
        )}
        {voice.phase === 'failed_validation' && (
          <Text style={styles.errorText}>
            Validation failed (clipping or insufficient active speech). Please retry.
          </Text>
        )}
      </View>

      {voice.hasPermission === false && (
        <Text style={styles.errorText}>
          Microphone permission is required to record voice samples.
        </Text>
      )}

      {(voice.phase === 'idle' || voice.phase === 'ambient_failed') && (
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => void voice.startAmbientCheck()}
        >
          <Text style={styles.btnText}>1. Run 1.5s Silent Room Check</Text>
        </TouchableOpacity>
      )}

      {voice.phase === 'ready_to_record' && (
        <TouchableOpacity
          style={styles.recordBtn}
          onPress={() => void voice.startRecording()}
        >
          <Text style={styles.btnText}>2. Start Sustained &ldquo;Ahhh&rdquo; Recording</Text>
        </TouchableOpacity>
      )}

      {voice.phase === 'recording' && (
        <TouchableOpacity
          style={styles.stopBtn}
          onPress={() => void voice.stopRecording()}
        >
          <Text style={styles.btnText}>Stop Recording</Text>
        </TouchableOpacity>
      )}

      {(voice.phase === 'completed' || voice.phase === 'failed_validation') && (
        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.retakeBtn} onPress={voice.reset}>
            <Text style={styles.btnText}>Retake</Text>
          </TouchableOpacity>
          {voice.phase === 'completed' && (
            <TouchableOpacity
              style={styles.confirmBtn}
              onPress={() => void handleSaveAndContinue()}
            >
              <Text style={styles.btnText}>Review Session</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' },
  content: { padding: 20, gap: 16 },
  title: { color: '#F8FAFC', fontSize: 24, fontWeight: '800' },
  subtitle: { color: '#94A3B8', fontSize: 13 },
  statusBox: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 6,
  },
  statusLabel: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  statusDetail: { color: '#CBD5E1', fontSize: 13 },
  errorText: { color: '#FCA5A5', fontSize: 13, marginTop: 4 },
  primaryBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  recordBtn: {
    backgroundColor: '#16A34A',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  stopBtn: {
    backgroundColor: '#DC2626',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  actionRow: { flexDirection: 'row', gap: 12 },
  retakeBtn: {
    flex: 1,
    backgroundColor: '#334155',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  confirmBtn: {
    flex: 1,
    backgroundColor: '#16A34A',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
