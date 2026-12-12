import React, { useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAudioPlayer } from 'expo-audio';
import { useSession } from '../context/SessionContext';
import { ModalityAsset, RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'SessionReview'>;

export const SessionReviewScreen: React.FC<Props> = ({ navigation }) => {
  const { activeSession, queueActiveSession } = useSession();
  const [isSaving, setIsSaving] = useState(false);

  const audioPlayer = useAudioPlayer(activeSession?.voice?.localUri ?? null);

  const allCaptured = Boolean(
    activeSession?.leftHand &&
      activeSession?.rightHand &&
      activeSession?.tongue &&
      activeSession?.voice
  );

  const handleQueueAndUpload = async () => {
    if (!allCaptured || isSaving) return;
    setIsSaving(true);
    try {
      await queueActiveSession();
      navigation.navigate('UploadComplete');
    } finally {
      setIsSaving(false);
    }
  };

  const renderImageCard = (
    title: string,
    asset: ModalityAsset | undefined,
    onRetake: () => void
  ) => (
    <TouchableOpacity style={styles.card} onPress={onRetake}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={[styles.badge, asset?.metrics.passed ? styles.badgePass : styles.badgePending]}>
          {asset ? (asset.metrics.passed ? 'PASSED' : 'OVERRIDE') : 'MISSING'}
        </Text>
      </View>
      {asset?.localUri && !asset.localUri.startsWith('mock://') ? (
        <Image source={{ uri: asset.localUri }} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, styles.thumbPlaceholder]}>
          <Text style={styles.placeholderText}>
            {asset ? asset.localUri : 'Not captured yet'}
          </Text>
        </View>
      )}
      {asset && (
        <Text style={styles.metaText}>
          Sharpness: {asset.metrics.sharpnessScore ?? '-'} • Brightness:{' '}
          {asset.metrics.brightnessMean ?? '-'} (Tap to retake)
        </Text>
      )}
    </TouchableOpacity>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Session Review</Text>
      <Text style={styles.subtitle}>
        Subject: {activeSession?.subjectId ?? '-'} • Mode: {activeSession?.mode ?? '-'}
      </Text>

      {renderImageCard('1. Left Hand Nails', activeSession?.leftHand, () =>
        navigation.navigate('LeftHand', { isRetake: true })
      )}
      {renderImageCard('2. Right Hand Nails', activeSession?.rightHand, () =>
        navigation.navigate('RightHand', { isRetake: true })
      )}
      {renderImageCard('3. Tongue Surface', activeSession?.tongue, () =>
        navigation.navigate('TongueCapture', { isRetake: true })
      )}

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>4. Voice Recording</Text>
          <Text
            style={[
              styles.badge,
              activeSession?.voice?.metrics.passed ? styles.badgePass : styles.badgePending,
            ]}
          >
            {activeSession?.voice ? 'PASSED' : 'MISSING'}
          </Text>
        </View>
        {activeSession?.voice ? (
          <>
            <Text style={styles.metaText}>
              Noise Floor: {activeSession.voice.metrics.ambientNoiseDbfs} dBFS • Active:{' '}
              {activeSession.voice.metrics.activeSpeechSec}s
            </Text>
            <View style={styles.audioActions}>
              <TouchableOpacity
                style={styles.playBtn}
                onPress={() => {
                  audioPlayer.seekTo(0);
                  audioPlayer.play();
                }}
              >
                <Text style={styles.playBtnText}>Play Sample</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.retakeLinkBtn}
                onPress={() => navigation.navigate('VoiceCapture', { isRetake: true })}
              >
                <Text style={styles.playBtnText}>Retake Voice</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <Text style={styles.placeholderText}>No voice sample recorded</Text>
        )}
      </View>

      <TouchableOpacity
        style={[styles.primaryBtn, (!allCaptured || isSaving) && styles.disabledBtn]}
        disabled={!allCaptured || isSaving}
        onPress={() => void handleQueueAndUpload()}
      >
        <Text style={styles.primaryBtnText}>
          {isSaving ? 'Saving Bundle...' : 'Save Offline & Sync Session'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' },
  content: { padding: 20, gap: 14 },
  title: { color: '#F8FAFC', fontSize: 24, fontWeight: '800' },
  subtitle: { color: '#94A3B8', fontSize: 13 },
  card: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 8,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: '700' },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  badgePass: { backgroundColor: 'rgba(34, 197, 94, 0.2)', color: '#86EFAC' },
  badgePending: { backgroundColor: 'rgba(234, 179, 8, 0.2)', color: '#FDE68A' },
  thumb: { width: '100%', height: 140, borderRadius: 10, backgroundColor: '#1E293B' },
  thumbPlaceholder: { justifyContent: 'center', alignItems: 'center', padding: 12 },
  placeholderText: { color: '#94A3B8', fontSize: 12, textAlign: 'center' },
  metaText: { color: '#CBD5E1', fontSize: 12 },
  audioActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  playBtn: {
    flex: 1,
    backgroundColor: '#0284C7',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  retakeLinkBtn: {
    flex: 1,
    backgroundColor: '#334155',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  playBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  primaryBtn: {
    backgroundColor: '#16A34A',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  disabledBtn: { opacity: 0.45 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
