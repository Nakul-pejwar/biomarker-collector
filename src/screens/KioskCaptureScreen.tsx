import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { File } from 'expo-file-system';
import {
  Camera,
  useCameraDevice,
  useCameraFormat,
  useCameraPermission,
} from 'react-native-vision-camera';
import { analyzeCaptureWithMediaPipe } from '../../modules/biomarker-mediapipe';
import { AudioWaveformMeter } from '../components/AudioWaveformMeter';
import { QualityStatusPill } from '../components/QualityStatusPill';
import { PHONATION_SCRIPT } from '../config/qualityThresholds';
import { useSession } from '../context/SessionContext';
import { useVoiceValidator } from '../hooks/useVoiceValidator';
import { persistSessionMedia } from '../services/localQueueService';
import { updateQueueSession } from '../services/queueService';
import { uploadMediaFile } from '../services/supabaseClient';
import { SHAPLY_COLORS } from '../theme/shaplyTheme';
import { QualityMetrics, QueueStep, RootStackParamList } from '../types/session';
import { analyzePhotoQuality } from '../utils/frameQuality';

type Props = NativeStackScreenProps<RootStackParamList, 'KioskCapture'>;

interface CapturedSample {
  localUri: string;
  metrics: QualityMetrics;
}

function safeDeleteFile(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Ignore cleanup errors
  }
}

export const KioskCaptureScreen: React.FC<Props> = ({ navigation, route }) => {
  const { queueSession } = route.params;
  const isFocused = useIsFocused();
  const { thresholds } = useSession();
  const { hasPermission, requestPermission } = useCameraPermission();

  const [step, setStep] = useState<QueueStep>('eight_fingers');
  const [cameraPosition, setCameraPosition] = useState<'front' | 'back'>('front');
  const [statusMessage, setStatusMessage] = useState<string>('Show all 8 fingers in front of camera...');
  const [statusPassed, setStatusPassed] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [transitionInfo, setTransitionInfo] = useState<{
    completedTitle: string;
    nextTitle: string;
    nextHint: string;
  } | null>(null);
  const transitionAnim = useRef(new Animated.Value(0)).current;
  const isTransitioningRef = useRef<boolean>(false);

  const [samples, setSamples] = useState<{
    eightFingers?: CapturedSample;
    bothThumbs?: CapturedSample;
    tongue?: CapturedSample;
  }>({});

  const cameraRef = useRef<Camera | null>(null);
  const isCheckingRef = useRef<boolean>(false);
  const uploadStartedRef = useRef<boolean>(false);
  const consecutiveRef = useRef<number>(0);
  const sessionStartedAtRef = useRef<number>(Date.now());
  const eventsRef = useRef<Array<{ event: string; seconds: number; method?: string }>>([
    { event: 'session_started', seconds: 0 },
    { event: 'eight_fingers_prompt', seconds: 0 },
  ]);

  useEffect(() => {
    const t = setInterval(() => {
      setElapsedSec(Number(((Date.now() - sessionStartedAtRef.current) / 1000).toFixed(1)));
    }, 500);
    return () => clearInterval(t);
  }, []);

  const device = useCameraDevice(cameraPosition);
  const format = useCameraFormat(device, [
    { photoResolution: { width: 1280, height: 720 } },
    { fps: 30 },
  ]);

  const voice = useVoiceValidator(thresholds.voice);

  useEffect(() => {
    if (!hasPermission) {
      void requestPermission();
    }
  }, [hasPermission, requestPermission]);

  const advanceStep = useCallback(
    async (nextStep: QueueStep) => {
      consecutiveRef.current = 0;
      const sec = Number(((Date.now() - sessionStartedAtRef.current) / 1000).toFixed(3));
      eventsRef.current.push({ event: `${nextStep}_prompt`, seconds: sec });

      const showPopup =
        nextStep === 'both_thumbs' ||
        nextStep === 'tongue' ||
        nextStep === 'voice';

      if (showPopup) {
        isTransitioningRef.current = true;
        Vibration.vibrate(80);
        const info =
          nextStep === 'both_thumbs'
            ? {
                completedTitle: '8 Fingers Captured!',
                nextTitle: 'Next: Step 2 — Both Thumbs',
                nextHint: 'Place both thumbs side-by-side in front of the camera',
              }
            : nextStep === 'tongue'
            ? {
                completedTitle: 'Both Thumbs Captured!',
                nextTitle: 'Next: Step 3 — Tongue Surface',
                nextHint: 'Open your mouth wide and extend your tongue',
              }
            : {
                completedTitle: 'Tongue Captured!',
                nextTitle: 'Next: Step 4 — Voice Capture',
                nextHint: 'Stay quiet 1.5s, then say "Ahhh" for 5 seconds',
              };

        setTransitionInfo(info);
        transitionAnim.setValue(0);
        Animated.spring(transitionAnim, {
          toValue: 1,
          useNativeDriver: true,
          friction: 7,
        }).start();

        setTimeout(() => {
          setTransitionInfo(null);
          isTransitioningRef.current = false;
        }, 1500);
      }

      setStep(nextStep);
      setStatusPassed(false);
      setStatusMessage(
        nextStep === 'both_thumbs'
          ? 'Now show BOTH thumbs side-by-side...'
          : nextStep === 'tongue'
          ? 'Open mouth wide & extend tongue...'
          : nextStep === 'voice'
          ? 'Checking quiet room...'
          : 'Processing...'
      );
      try {
        await updateQueueSession(queueSession.id, { current_step: nextStep });
      } catch {
        // Non-fatal if offline
      }
    },
    [queueSession.id, transitionAnim]
  );

  const checkAndAutoCapture = useCallback(async () => {
    if (!cameraRef.current || isCheckingRef.current || isTransitioningRef.current) return;
    if (step !== 'eight_fingers' && step !== 'both_thumbs' && step !== 'tongue') return;

    isCheckingRef.current = true;
    let rawUri = '';

    try {
      const photo = await cameraRef.current.takePhoto({
        flash: 'off',
        enableShutterSound: false,
      });
      rawUri = photo.path.startsWith('file://') ? photo.path : `file://${photo.path}`;

      const mp = await analyzeCaptureWithMediaPipe(rawUri);
      const fallback = mp ? null : await analyzePhotoQuality(rawUri);

      const brightnessMean = mp ? mp.brightnessMean : fallback?.brightnessMean ?? 0;
      const sharpnessScore = mp ? mp.sharpnessScore : fallback?.sharpnessScore ?? 0;
      const glareRatio = mp ? mp.glareRatio : fallback?.glareRatio ?? 0;

      if (step === 'eight_fingers' || step === 'both_thumbs') {
        if (mp) {
          if (step === 'eight_fingers') {
            if (mp.handsCount < 2) {
              consecutiveRef.current = 0;
              safeDeleteFile(rawUri);
              setStatusPassed(false);
              setStatusMessage(
                mp.handsCount === 0
                  ? 'Place all 8 fingers in front of the camera'
                  : 'Show BOTH hands (8 fingers) side-by-side'
              );
              return;
            }
            const nonThumbTips = mp.hands.flatMap((h) =>
              h.fingertips.filter((f) => f.index !== 4)
            );
            const allInFrame =
              nonThumbTips.length === 8 &&
              nonThumbTips.every(
                (f) => f.x >= 0.04 && f.x <= 0.96 && f.y >= 0.05 && f.y <= 0.95
              );
            if (!allInFrame) {
              consecutiveRef.current = 0;
              safeDeleteFile(rawUri);
              setStatusPassed(false);
              setStatusMessage('Keep all 8 fingertips clearly inside the camera view');
              return;
            }
          } else {
            // both_thumbs: MediaPipe palm detector often misses closed fists pointing head-on,
            // so allow 2-hand MediaPipe OR 1-hand/0-hand with pixel skin-presence verification.
            const thumbTips = mp.hands.flatMap((h) =>
              h.fingertips.filter((f) => f.index === 4)
            );
            const twoThumbsByMp =
              thumbTips.length >= 2 &&
              thumbTips.every(
                (f) => f.x >= 0.05 && f.x <= 0.95 && f.y >= 0.05 && f.y <= 0.95
              );

            if (!twoThumbsByMp) {
              const thumbPixelCheck = await analyzePhotoQuality(rawUri);
              if (thumbPixelCheck.skinRatio < 0.08) {
                consecutiveRef.current = 0;
                safeDeleteFile(rawUri);
                setStatusPassed(false);
                setStatusMessage('Place BOTH thumbs side-by-side in front of the camera');
                return;
              }
            }
          }
        } else if (fallback) {
          const minSkin = step === 'eight_fingers' ? 0.06 : 0.03;
          const maxWidthAllowed = step === 'eight_fingers' ? 0.28 : 0.3;
          if (fallback.skinRatio < minSkin || fallback.maxBlobWidthRatio > maxWidthAllowed) {
            consecutiveRef.current = 0;
            safeDeleteFile(rawUri);
            setStatusPassed(false);
            setStatusMessage('Show your fingers clearly in front of the camera');
            return;
          }
        }

        const brightnessOk =
          brightnessMean >= thresholds.hand.minBrightnessMean &&
          brightnessMean <= thresholds.hand.maxBrightnessMean;
        const glareOk = glareRatio <= thresholds.hand.maxSpecularGlareRatio;
        const sharpnessOk = sharpnessScore >= thresholds.hand.minLaplacianVariance;

        if (!brightnessOk) {
          consecutiveRef.current = 0;
          safeDeleteFile(rawUri);
          setStatusPassed(false);
          setStatusMessage(
            brightnessMean < thresholds.hand.minBrightnessMean
              ? `Too dark (Brightness ${Math.round(brightnessMean)}) — improve light`
              : `Too bright (Brightness ${Math.round(brightnessMean)})`
          );
          return;
        }
        if (!glareOk) {
          consecutiveRef.current = 0;
          safeDeleteFile(rawUri);
          setStatusPassed(false);
          setStatusMessage(`Too much glare (${Math.round(glareRatio * 100)}%)`);
          return;
        }
        if (!sharpnessOk) {
          consecutiveRef.current = 0;
          safeDeleteFile(rawUri);
          setStatusPassed(false);
          setStatusMessage(`Hold steady — image blurry (${Math.round(sharpnessScore)})`);
          return;
        }

        consecutiveRef.current += 1;
        if (consecutiveRef.current < 2) {
          safeDeleteFile(rawUri);
          setStatusPassed(true);
          setStatusMessage('Hold steady... confirming (1/2)');
          return;
        }

        eventsRef.current.push({
          event: `${step}_confirmed`,
          method: mp ? 'mediapipe_hand_landmarker' : 'quality_gate',
          seconds: Number(((Date.now() - sessionStartedAtRef.current) / 1000).toFixed(3)),
        });
        setStatusPassed(true);
        setStatusMessage('Confirmed (2/2)! Moving to next step...');

        const filename =
          step === 'eight_fingers' ? 'eight_fingers.jpg' : 'both_thumbs.jpg';
        const persistedUri = await persistSessionMedia(queueSession.id, rawUri, filename);
        const sample: CapturedSample = {
          localUri: persistedUri,
          metrics: {
            passed: true,
            sharpnessScore: Math.round(sharpnessScore),
            brightnessMean: Math.round(brightnessMean),
            glareRatio: Number(glareRatio.toFixed(3)),
            landmarks: mp
              ? mp.hands.flatMap((h) => h.fingertips.map((f) => [f.x, f.y, f.z]))
              : undefined,
            capturedAt: new Date().toISOString(),
          },
        };

        setSamples((prev) => ({
          ...prev,
          [step === 'eight_fingers' ? 'eightFingers' : 'bothThumbs']: sample,
        }));

        await advanceStep(step === 'eight_fingers' ? 'both_thumbs' : 'tongue');
        return;
      }

      if (step === 'tongue') {
        if (mp) {
          if (!mp.faceDetected) {
            consecutiveRef.current = 0;
            safeDeleteFile(rawUri);
            setStatusPassed(false);
            setStatusMessage('Face not detected — look straight at camera');
            return;
          }
          if (
            mp.jawOpenScore < thresholds.tongue.minJawOpenScore ||
            mp.lipSeparationNorm < thresholds.tongue.minLipSeparationNorm
          ) {
            consecutiveRef.current = 0;
            safeDeleteFile(rawUri);
            setStatusPassed(false);
            setStatusMessage(
              `Open mouth wider & extend tongue (jawOpen ${mp.jawOpenScore.toFixed(2)})`
            );
            return;
          }
          if (!mp.mouthCentered) {
            consecutiveRef.current = 0;
            safeDeleteFile(rawUri);
            setStatusPassed(false);
            setStatusMessage('Center your face in front of the camera');
            return;
          }
        } else if (fallback && fallback.skinRatio < 0.08) {
          consecutiveRef.current = 0;
          safeDeleteFile(rawUri);
          setStatusPassed(false);
          setStatusMessage('Face the camera & extend your tongue');
          return;
        }

        const brightnessOk =
          brightnessMean >= thresholds.tongue.minBrightnessMean &&
          brightnessMean <= thresholds.tongue.maxBrightnessMean;
        const sharpnessOk = sharpnessScore >= thresholds.tongue.minLaplacianVariance;

        if (!brightnessOk) {
          consecutiveRef.current = 0;
          safeDeleteFile(rawUri);
          setStatusPassed(false);
          setStatusMessage(
            `Lighting out of range (Brightness ${Math.round(brightnessMean)})`
          );
          return;
        }
        if (!sharpnessOk) {
          consecutiveRef.current = 0;
          safeDeleteFile(rawUri);
          setStatusPassed(false);
          setStatusMessage(`Hold steady — blurry (${Math.round(sharpnessScore)})`);
          return;
        }

        consecutiveRef.current += 1;
        if (consecutiveRef.current < 2) {
          safeDeleteFile(rawUri);
          setStatusPassed(true);
          setStatusMessage('Hold tongue steady... confirming (1/2)');
          return;
        }

        eventsRef.current.push({
          event: 'tongue_confirmed',
          method: mp ? 'mediapipe_face_landmarker' : 'quality_gate',
          seconds: Number(((Date.now() - sessionStartedAtRef.current) / 1000).toFixed(3)),
        });
        setStatusPassed(true);
        setStatusMessage('Tongue confirmed (2/2)! Starting voice check...');

        const persistedUri = await persistSessionMedia(
          queueSession.id,
          rawUri,
          'tongue.jpg'
        );
        setSamples((prev) => ({
          ...prev,
          tongue: {
            localUri: persistedUri,
            metrics: {
              passed: true,
              jawOpenScore: Number(
                (mp ? mp.jawOpenScore : thresholds.tongue.minJawOpenScore).toFixed(2)
              ),
              sharpnessScore: Math.round(sharpnessScore),
              brightnessMean: Math.round(brightnessMean),
              capturedAt: new Date().toISOString(),
            },
          },
        }));

        await advanceStep('voice');
      }
    } catch (err) {
      if (rawUri) safeDeleteFile(rawUri);
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[KioskCaptureScreen] auto-check error:', msg);
    } finally {
      isCheckingRef.current = false;
    }
  }, [advanceStep, queueSession.id, step, thresholds]);

  const isCameraStep =
    step === 'eight_fingers' || step === 'both_thumbs' || step === 'tongue';

  useEffect(() => {
    if (!isFocused || !hasPermission || !isCameraStep || !device) return;

    const initialTimer = setTimeout(() => {
      void checkAndAutoCapture();
    }, 1200);

    const interval = setInterval(() => {
      void checkAndAutoCapture();
    }, 1600);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [checkAndAutoCapture, device, hasPermission, isCameraStep, isFocused]);

  const finishAndUpload = useCallback(async () => {
    if (!voice.recordedUri || uploadStartedRef.current) return;
    uploadStartedRef.current = true;
    try {
      await advanceStep('uploading');
      const voiceLocalUri = await persistSessionMedia(
        queueSession.id,
        voice.recordedUri,
        'voice.wav'
      );

      const prefix = `${queueSession.subject_code}/${queueSession.id}`;
      const [eightFingersPath, thumbsPath, tonguePath, voicePath] = await Promise.all([
        samples.eightFingers
          ? uploadMediaFile(
              samples.eightFingers.localUri,
              `${prefix}/eight_fingers.jpg`,
              'image/jpeg'
            )
          : Promise.resolve(null),
        samples.bothThumbs
          ? uploadMediaFile(
              samples.bothThumbs.localUri,
              `${prefix}/both_thumbs.jpg`,
              'image/jpeg'
            )
          : Promise.resolve(null),
        samples.tongue
          ? uploadMediaFile(samples.tongue.localUri, `${prefix}/tongue.jpg`, 'image/jpeg')
          : Promise.resolve(null),
        uploadMediaFile(voiceLocalUri, `${prefix}/voice.wav`, 'audio/wav'),
      ]);

      await updateQueueSession(queueSession.id, {
        status: 'completed',
        current_step: 'completed',
        both_hands_path: eightFingersPath,
        thumbs_path: thumbsPath,
        left_hand_path: null,
        right_hand_path: null,
        tongue_path: tonguePath,
        voice_path: voicePath,
        quality_report: {
          captureType: 'eight_fingers_plus_thumbs',
          eightFingers: samples.eightFingers?.metrics,
          bothThumbs: samples.bothThumbs?.metrics,
          tongue: samples.tongue?.metrics,
          voice: {
            ...voice.latestMetrics,
            phonationScript: [...PHONATION_SCRIPT],
            phonationDurationSec: thresholds.voice.phonationDurationSec,
            phonationRounds: thresholds.voice.phonationRounds,
          },
          events: eventsRef.current,
        },
        completed_at: new Date().toISOString(),
      });

      setStep('completed');
      setTimeout(() => {
        navigation.navigate('KioskQueue');
      }, 3000);
    } catch (err) {
      uploadStartedRef.current = false;
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Upload Failed', msg);
      setStep('voice');
      voice.reset();
    }
  }, [
    advanceStep,
    navigation,
    queueSession.id,
    queueSession.subject_code,
    samples.bothThumbs,
    samples.eightFingers,
    samples.tongue,
    voice,
  ]);

  const voiceActionsRef = useRef({
    startAmbientCheck: voice.startAmbientCheck,
    startRecording: voice.startRecording,
    stopRecording: voice.stopRecording,
    reset: voice.reset,
    finishAndUpload,
  });
  voiceActionsRef.current = {
    startAmbientCheck: voice.startAmbientCheck,
    startRecording: voice.startRecording,
    stopRecording: voice.stopRecording,
    reset: voice.reset,
    finishAndUpload,
  };

  const voicePhase = voice.phase;
  const voiceElapsedSec = voice.elapsedSec;
  const voiceActiveSpeechSec = voice.activeSpeechSec;
  const voicePassed = voice.latestMetrics.passed;

  useEffect(() => {
    if (step !== 'voice') return;

    if (voicePhase === 'idle') {
      const t = setTimeout(() => {
        void voiceActionsRef.current.startAmbientCheck();
      }, 350);
      return () => clearTimeout(t);
    }

    if (voicePhase === 'ready_to_record') {
      const t = setTimeout(() => {
        void voiceActionsRef.current.startRecording();
      }, 300);
      return () => clearTimeout(t);
    }

    if (
      voicePhase === 'recording' &&
      (voiceActiveSpeechSec >= thresholds.voice.targetRecordDurationSec ||
        voiceElapsedSec >= 120)
    ) {
      void voiceActionsRef.current.stopRecording();
      return;
    }

    if (voicePhase === 'completed' && voicePassed) {
      void voiceActionsRef.current.finishAndUpload();
      return;
    }

    if (voicePhase === 'ambient_failed' || voicePhase === 'failed_validation') {
      const t = setTimeout(() => {
        voiceActionsRef.current.reset();
      }, 2000);
      return () => clearTimeout(t);
    }
  }, [
    step,
    thresholds.voice.targetRecordDurationSec,
    voiceActiveSpeechSec,
    voiceElapsedSec,
    voicePassed,
    voicePhase,
  ]);

  if (!hasPermission && isCameraStep) {
    return (
      <View style={styles.centered}>
        <Text style={styles.doneTitle}>Camera Permission Required</Text>
        <Text style={styles.doneSub}>
          Allow camera access so the kiosk stand can capture nail and tongue images.
        </Text>
        <TouchableOpacity
          style={[styles.primaryBtn, { paddingHorizontal: 24, marginTop: 20 }]}
          onPress={() => {
            void requestPermission().then((granted) => {
              if (!granted) void Linking.openSettings();
            });
          }}
        >
          <Text style={styles.btnText}>Grant Camera Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (step === 'uploading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={SHAPLY_COLORS.primary} />
        <Text style={styles.doneTitle}>Uploading Samples...</Text>
        <Text style={styles.doneSub}>Please wait a moment.</Text>
      </View>
    );
  }

  if (step === 'completed') {
    return (
      <View style={styles.centered}>
        <Text style={styles.doneBadge}>ALL SAMPLES RECORDED</Text>
        <Text style={styles.doneTitle}>Thank You, {queueSession.full_name}!</Text>
        <Text style={styles.doneSub}>
          Next participant please. Returning to queue...
        </Text>
      </View>
    );
  }

  if (step === 'voice') {
    const perPhonation = thresholds.voice.phonationDurationSec;
    const totalPerRound = PHONATION_SCRIPT.length * perPhonation;
    const clampedElapsed = Math.min(
      voice.activeSpeechSec,
      Math.max(0, thresholds.voice.targetRecordDurationSec - 0.01)
    );
    const currentRound = Math.min(
      thresholds.voice.phonationRounds,
      Math.floor(clampedElapsed / totalPerRound) + 1
    );
    const roundElapsed = clampedElapsed % totalPerRound;
    const syllableIdx = Math.min(
      PHONATION_SCRIPT.length - 1,
      Math.floor(roundElapsed / perPhonation)
    );
    const syllableElapsed = roundElapsed % perPhonation;
    const syllableRemaining = Math.max(0, perPhonation - syllableElapsed);
    const syllableProgressPct = Math.min(100, (syllableElapsed / perPhonation) * 100);
    const currentSyllable = PHONATION_SCRIPT[syllableIdx];

    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.voiceContent}>
        <Text style={styles.participantTag}>
          {queueSession.full_name} ({queueSession.subject_code}) • {elapsedSec.toFixed(1)}s
        </Text>
        <Text style={styles.stepHeader}>Step 4 of 4 • Guided Phonation</Text>
        <Text style={styles.voiceSub}>
          {voice.phase === 'checking_ambient'
            ? 'Stay silent for 1.5s (checking room noise)...'
            : voice.phase === 'recording'
            ? `Round ${currentRound} of ${thresholds.voice.phonationRounds} • Active Speech: ${voice.activeSpeechSec.toFixed(
                1
              )}s / ${thresholds.voice.targetRecordDurationSec}s`
            : voice.phase === 'ambient_failed'
            ? 'Room too noisy — retrying automatically...'
            : voice.phase === 'failed_validation'
            ? 'Speak louder & clearer — retrying automatically...'
            : 'Preparing microphone...'}
        </Text>

        {voice.phase === 'recording' && (
          <View style={styles.phonationCard}>
            <View style={styles.phonationTopRow}>
              <Text style={styles.roundBadge}>
                ROUND {currentRound} / {thresholds.voice.phonationRounds}
              </Text>
              <Text style={styles.loudnessHint}>~65–70 dB at 20 cm</Text>
            </View>

            <View style={styles.syllableStrip}>
              {PHONATION_SCRIPT.map((token, idx) => {
                const done = idx < syllableIdx;
                const active = idx === syllableIdx;
                return (
                  <View
                    key={token}
                    style={[
                      styles.syllablePill,
                      done && styles.syllablePillDone,
                      active && styles.syllablePillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.syllablePillText,
                        done && styles.syllablePillTextDone,
                        active && styles.syllablePillTextActive,
                      ]}
                    >
                      {token}
                    </Text>
                  </View>
                );
              })}
            </View>

            <Text style={styles.activeSyllable}>{currentSyllable}</Text>
            <Text style={[styles.syllableTimer, !voice.isSpeaking && styles.syllableWaiting]}>
              {voice.isSpeaking
                ? `● Voice detected — Hold "${currentSyllable}" (${syllableRemaining.toFixed(1)}s)`
                : `○ Speak "${currentSyllable}" clearly (${syllableRemaining.toFixed(1)}s left)`}
            </Text>

            <View style={styles.syllableBarTrack}>
              <View
                style={[styles.syllableBarFill, { width: `${syllableProgressPct}%` }]}
              />
            </View>
          </View>
        )}

        {voice.errorMessage && (
          <View style={styles.warnBox}>
            <Text style={styles.warnBoxText}>{voice.errorMessage}</Text>
          </View>
        )}
        <QualityStatusPill checks={voice.checks} />
        <AudioWaveformMeter
          currentDbfs={voice.currentDbfs}
          ambientLimitDbfs={thresholds.voice.maxAmbientNoiseDbfs}
          clippingLimitDbfs={thresholds.voice.maxPeakDbfs}
        />
        {transitionInfo && (
          <View style={styles.voiceTransitionCard}>
            <Text style={styles.transitionDone}>✓ {transitionInfo.completedTitle}</Text>
            <Text style={styles.transitionNext}>{transitionInfo.nextTitle}</Text>
            <Text style={styles.transitionHint}>{transitionInfo.nextHint}</Text>
          </View>
        )}
      </ScrollView>
    );
  }

  const stepTitle =
    step === 'eight_fingers'
      ? 'Step 1 of 4: Show 8 Fingers'
      : step === 'both_thumbs'
      ? 'Step 2 of 4: Show Both Thumbs'
      : 'Step 3 of 4: Show Tongue';

  return (
    <View style={styles.container}>
      {device ? (
        <Camera
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          device={device}
          format={format}
          isActive={isFocused && isCameraStep}
          photo
          video={false}
          audio={false}
          onError={(err) => {
            console.warn('[KioskCaptureScreen] Camera error:', err.code, err.message);
            setCameraError(`${err.code}: ${err.message}`);
          }}
        />
      ) : (
        <View style={styles.centered}>
          <Text style={styles.doneSub}>No camera device available</Text>
        </View>
      )}

      <View style={styles.topBanner}>
        <Text style={styles.participantTag}>
          {queueSession.full_name} ({queueSession.subject_code}) • {elapsedSec.toFixed(1)}s
        </Text>
        <View style={styles.stepperRow}>
          {[
            { key: 'eight_fingers', label: '1. Fingers' },
            { key: 'both_thumbs', label: '2. Thumbs' },
            { key: 'tongue', label: '3. Tongue' },
            { key: 'voice', label: '4. Voice' },
          ].map((item, idx) => {
            const order = ['eight_fingers', 'both_thumbs', 'tongue', 'voice'];
            const currentIdx = order.indexOf(step);
            const done = idx < currentIdx;
            const active = idx === currentIdx;
            return (
              <View
                key={item.key}
                style={[
                  styles.stepChip,
                  done && styles.stepChipDone,
                  active && styles.stepChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.stepChipText,
                    done && styles.stepChipTextDone,
                    active && styles.stepChipTextActive,
                  ]}
                >
                  {done ? `✓ ${item.label}` : item.label}
                </Text>
              </View>
            );
          })}
        </View>
        <Text style={styles.stepTitle}>{stepTitle}</Text>
        <View style={[styles.statusPill, statusPassed && styles.statusPillPass]}>
          <Text style={[styles.statusText, statusPassed && styles.statusTextPass]}>
            {statusMessage}
          </Text>
        </View>
        {cameraError && (
          <View style={styles.warnBox}>
            <Text style={styles.warnBoxText}>{cameraError}</Text>
          </View>
        )}
      </View>

      {transitionInfo && (
        <View pointerEvents="none" style={styles.transitionOverlay}>
          <Animated.View
            style={[
              styles.transitionCard,
              {
                opacity: transitionAnim,
                transform: [
                  {
                    scale: transitionAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.85, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.checkBadge}>
              <Text style={styles.checkMark}>✓</Text>
            </View>
            <Text style={styles.transitionDone}>{transitionInfo.completedTitle}</Text>
            <Text style={styles.transitionNext}>{transitionInfo.nextTitle}</Text>
            <Text style={styles.transitionHint}>{transitionInfo.nextHint}</Text>
          </Animated.View>
        </View>
      )}

      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={styles.smallBtn}
          onPress={() =>
            setCameraPosition((prev) => (prev === 'front' ? 'back' : 'front'))
          }
        >
          <Text style={styles.smallBtnText}>Flip Cam</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: SHAPLY_COLORS.bg },
  centered: {
    flex: 1,
    backgroundColor: SHAPLY_COLORS.bg,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  topBanner: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    backgroundColor: 'rgba(23, 23, 31, 0.9)',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
  },
  participantTag: { color: SHAPLY_COLORS.violet, fontSize: 12, fontWeight: '800' },
  stepTitle: {
    color: SHAPLY_COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 2,
  },
  statusPill: {
    marginTop: 10,
    backgroundColor: SHAPLY_COLORS.surfaceInner,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
  },
  statusPillPass: {
    backgroundColor: SHAPLY_COLORS.greenBg,
    borderColor: SHAPLY_COLORS.green,
  },
  statusText: { color: SHAPLY_COLORS.gold, fontSize: 13, fontWeight: '700' },
  statusTextPass: { color: SHAPLY_COLORS.green },
  warnBox: {
    marginTop: 8,
    backgroundColor: SHAPLY_COLORS.dangerBg,
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.danger,
  },
  warnBoxText: { color: '#FECACA', fontSize: 12, fontWeight: '700' },
  stepperRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
    marginBottom: 8,
  },
  stepChip: {
    flex: 1,
    backgroundColor: SHAPLY_COLORS.surfaceInner,
    borderRadius: 999,
    paddingVertical: 5,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
  },
  stepChipDone: {
    backgroundColor: SHAPLY_COLORS.greenBg,
    borderColor: SHAPLY_COLORS.green,
  },
  stepChipActive: {
    backgroundColor: SHAPLY_COLORS.primary,
    borderColor: SHAPLY_COLORS.primary,
  },
  stepChipText: {
    color: SHAPLY_COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  stepChipTextDone: { color: SHAPLY_COLORS.green },
  stepChipTextActive: { color: SHAPLY_COLORS.primaryText, fontWeight: '800' },
  transitionOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(13, 13, 17, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  transitionCard: {
    width: '100%',
    backgroundColor: SHAPLY_COLORS.surface,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: SHAPLY_COLORS.green,
  },
  voiceTransitionCard: {
    backgroundColor: SHAPLY_COLORS.surface,
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: SHAPLY_COLORS.green,
    marginTop: 8,
  },
  checkBadge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: SHAPLY_COLORS.greenBg,
    borderWidth: 2,
    borderColor: SHAPLY_COLORS.green,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  checkMark: { color: SHAPLY_COLORS.green, fontSize: 30, fontWeight: '800' },
  transitionDone: {
    color: SHAPLY_COLORS.green,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  transitionNext: {
    color: SHAPLY_COLORS.primary,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
    textAlign: 'center',
  },
  transitionHint: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 14,
    marginTop: 6,
    textAlign: 'center',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 24,
    right: 16,
  },
  smallBtn: {
    backgroundColor: 'rgba(23, 23, 31, 0.9)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
  },
  smallBtnText: { color: SHAPLY_COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  phonationCard: {
    backgroundColor: SHAPLY_COLORS.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1.5,
    borderColor: SHAPLY_COLORS.primary,
    alignItems: 'center',
  },
  phonationTopRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  roundBadge: {
    color: SHAPLY_COLORS.violet,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  loudnessHint: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  syllableStrip: {
    width: '100%',
    flexDirection: 'row',
    gap: 6,
    marginBottom: 14,
  },
  syllablePill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: SHAPLY_COLORS.surfaceInner,
    borderWidth: 1,
    borderColor: SHAPLY_COLORS.border,
    alignItems: 'center',
  },
  syllablePillDone: {
    backgroundColor: SHAPLY_COLORS.greenBg,
    borderColor: SHAPLY_COLORS.green,
  },
  syllablePillActive: {
    backgroundColor: SHAPLY_COLORS.primary,
    borderColor: SHAPLY_COLORS.primary,
  },
  syllablePillText: {
    color: SHAPLY_COLORS.textMuted,
    fontSize: 16,
    fontWeight: '700',
  },
  syllablePillTextDone: { color: SHAPLY_COLORS.green },
  syllablePillTextActive: { color: SHAPLY_COLORS.primaryText, fontWeight: '800' },
  activeSyllable: {
    color: SHAPLY_COLORS.textPrimary,
    fontSize: 68,
    fontWeight: '800',
    lineHeight: 80,
  },
  syllableWaiting: {
    color: SHAPLY_COLORS.textSecondary,
  },
  syllableTimer: {
    color: SHAPLY_COLORS.gold,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 12,
  },
  syllableBarTrack: {
    width: '100%',
    height: 8,
    borderRadius: 999,
    backgroundColor: SHAPLY_COLORS.surfaceInner,
    overflow: 'hidden',
  },
  syllableBarFill: {
    height: '100%',
    backgroundColor: SHAPLY_COLORS.primary,
  },
  voiceContent: { padding: 20, paddingBottom: 40, gap: 14 },
  stepHeader: { color: SHAPLY_COLORS.textPrimary, fontSize: 22, fontWeight: '800' },
  voiceSub: { color: SHAPLY_COLORS.primary, fontSize: 15, fontWeight: '700' },
  primaryBtn: {
    backgroundColor: SHAPLY_COLORS.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  btnText: { color: SHAPLY_COLORS.primaryText, fontSize: 15, fontWeight: '800' },
  doneBadge: {
    color: SHAPLY_COLORS.green,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  doneTitle: {
    color: SHAPLY_COLORS.textPrimary,
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
  },
  doneSub: {
    color: SHAPLY_COLORS.textSecondary,
    fontSize: 15,
    textAlign: 'center',
    marginTop: 8,
  },
});
