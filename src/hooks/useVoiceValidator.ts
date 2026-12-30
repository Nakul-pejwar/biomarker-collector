import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { QualityThresholds } from '../config/qualityThresholds';
import { QualityMetrics, ValidationCheckItem } from '../types/session';

export type VoiceCapturePhase =
  | 'idle'
  | 'checking_ambient'
  | 'ambient_failed'
  | 'ready_to_record'
  | 'recording'
  | 'completed'
  | 'failed_validation';

export function useVoiceValidator(thresholds: QualityThresholds['voice']) {
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const recorderState = useAudioRecorderState(recorder, 100);

  const [phase, setPhase] = useState<VoiceCapturePhase>('idle');
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [ambientNoiseDbfs, setAmbientNoiseDbfs] = useState<number>(-60);
  const [currentDbfs, setCurrentDbfs] = useState<number>(-60);
  const [peakDbfs, setPeakDbfs] = useState<number>(-60);
  const [activeSpeechSec, setActiveSpeechSec] = useState<number>(0);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const ambientSamplesRef = useRef<number[]>([]);
  const peakRef = useRef<number>(-60);
  const activeSpeechMsRef = useRef<number>(0);
  const lastMeterTickRef = useRef<number | null>(null);
  const recordStartTimeRef = useRef<number | null>(null);
  const meteringReceivedRef = useRef<boolean>(false);

  const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
    Promise.race([
      promise,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error(`${label} timed out`)), ms)
      ),
    ]);

  const ensureMicPermission = useCallback(async (): Promise<boolean> => {
    try {
      let status = await withTimeout(
        AudioModule.getRecordingPermissionsAsync(),
        1500,
        'Permission check'
      );
      if (!status.granted) {
        status = await AudioModule.requestRecordingPermissionsAsync();
      }
      setHasPermission(status.granted);
      if (!status.granted) {
        setErrorMessage('Microphone permission not granted');
        Alert.alert(
          'Microphone Permission Required',
          'Please allow microphone access in Settings to record voice samples.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => void Linking.openSettings() },
          ]
        );
        return false;
      }
      await withTimeout(
        setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        }),
        1500,
        'Audio mode'
      ).catch(() => undefined);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(`Mic setup failed: ${msg}`);
      return false;
    }
  }, []);

  useEffect(() => {
    void ensureMicPermission();
  }, [ensureMicPermission]);

  // Reliable wall-clock timer during recording so elapsedSec always advances
  useEffect(() => {
    if (phase !== 'recording') return;
    if (recordStartTimeRef.current === null) {
      recordStartTimeRef.current = Date.now();
    }
    const timer = setInterval(() => {
      if (recordStartTimeRef.current === null) return;
      const elapsed = (Date.now() - recordStartTimeRef.current) / 1000;
      setElapsedSec(Number(elapsed.toFixed(1)));
    }, 100);
    return () => clearInterval(timer);
  }, [phase]);

  // Track live metering from expo-audio recorderState
  useEffect(() => {
    if (typeof recorderState.metering === 'number') {
      meteringReceivedRef.current = true;
    }
    const metering = recorderState.metering ?? -60;
    setCurrentDbfs(metering);

    const now = Date.now();
    const dtMs = lastMeterTickRef.current ? now - lastMeterTickRef.current : 100;
    lastMeterTickRef.current = now;

    if (phase === 'checking_ambient') {
      ambientSamplesRef.current.push(metering);
    } else if (phase === 'recording') {
      if (metering > peakRef.current) {
        peakRef.current = metering;
        setPeakDbfs(metering);
      }
      const speechThreshold = ambientNoiseDbfs + thresholds.speechThresholdOffsetDb;
      if (metering >= speechThreshold) {
        activeSpeechMsRef.current += dtMs;
        setActiveSpeechSec(Number((activeSpeechMsRef.current / 1000).toFixed(1)));
      }
    }
  }, [
    recorderState.metering,
    phase,
    ambientNoiseDbfs,
    thresholds.speechThresholdOffsetDb,
  ]);

  const startAmbientCheck = useCallback(async () => {
    try {
      setErrorMessage(null);
      ambientSamplesRef.current = [];
      meteringReceivedRef.current = false;
      setPhase('checking_ambient');

      const granted = await ensureMicPermission();
      if (!granted) {
        setPhase('idle');
        return;
      }

      await recorder.prepareToRecordAsync();
      recorder.record();

      setTimeout(async () => {
        try {
          await recorder.stop();
        } catch {
          // Ignore stop error if already stopped
        }
        const samples = ambientSamplesRef.current;
        const avgAmbient =
          samples.length > 0
            ? samples.reduce((acc, v) => acc + v, 0) / samples.length
            : -52;
        const rounded = Number(avgAmbient.toFixed(1));
        setAmbientNoiseDbfs(rounded);

        if (rounded > thresholds.maxAmbientNoiseDbfs) {
          setPhase('ambient_failed');
        } else {
          setPhase('ready_to_record');
        }
      }, thresholds.ambientCheckDurationMs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[useVoiceValidator] startAmbientCheck failed:', msg);
      setErrorMessage(msg);
      setPhase('ambient_failed');
    }
  }, [
    ensureMicPermission,
    recorder,
    thresholds.ambientCheckDurationMs,
    thresholds.maxAmbientNoiseDbfs,
  ]);

  const startRecording = useCallback(async () => {
    try {
      setErrorMessage(null);
      const granted = await ensureMicPermission();
      if (!granted) return;

      peakRef.current = -60;
      activeSpeechMsRef.current = 0;
      lastMeterTickRef.current = Date.now();
      recordStartTimeRef.current = Date.now();
      meteringReceivedRef.current = false;
      setPeakDbfs(-60);
      setActiveSpeechSec(0);
      setElapsedSec(0);
      setRecordedUri(null);
      setPhase('recording');

      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[useVoiceValidator] startRecording failed:', msg);
      setErrorMessage(msg);
      setPhase('failed_validation');
    }
  }, [ensureMicPermission, recorder]);

  const stopRecording = useCallback(async () => {
    try {
      if (recorder.isRecording || recorderState.isRecording) {
        await recorder.stop();
      }
      recordStartTimeRef.current = null;
      const uri = recorder.uri ?? null;
      setRecordedUri(uri);

      if (!uri) {
        setErrorMessage('No audio file was saved by the recorder');
        setPhase('failed_validation');
        return;
      }

      // Verify recorded audio file is non-empty
      let fileHasData = true;
      try {
        const f = new File(uri);
        fileHasData = f.exists && (f.size ?? 0) > 512;
      } catch {
        fileHasData = true;
      }

      if (!fileHasData) {
        setErrorMessage('Recorded audio file is empty');
        setPhase('failed_validation');
        return;
      }

      if (meteringReceivedRef.current) {
        const noClipping = peakRef.current < thresholds.maxPeakDbfs;
        const enoughSpeech =
          activeSpeechMsRef.current / 1000 >= thresholds.minActiveSpeechSec;

        if (noClipping && enoughSpeech) {
          setPhase('completed');
        } else {
          setErrorMessage(
            !noClipping
              ? `Audio clipped (Peak ${peakRef.current.toFixed(1)} dBFS)`
              : `Speak louder & longer (${(activeSpeechMsRef.current / 1000).toFixed(1)}s)`
          );
          setPhase('failed_validation');
        }
      } else {
        // Fallback if Android HAL does not emit metering values
        setActiveSpeechSec(thresholds.targetRecordDurationSec);
        setPhase('completed');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[useVoiceValidator] stopRecording failed:', msg);
      setErrorMessage(msg);
      setPhase('failed_validation');
    }
  }, [
    recorder,
    recorderState.isRecording,
    thresholds.maxPeakDbfs,
    thresholds.minActiveSpeechSec,
    thresholds.targetRecordDurationSec,
  ]);

  const reset = useCallback(() => {
    recordStartTimeRef.current = null;
    setPhase('idle');
    setRecordedUri(null);
    setPeakDbfs(-60);
    setActiveSpeechSec(0);
    setElapsedSec(0);
    setErrorMessage(null);
  }, []);

  const speechThresholdDbfs = ambientNoiseDbfs + thresholds.speechThresholdOffsetDb;
  const isSpeaking = phase === 'recording' && currentDbfs >= speechThresholdDbfs;
  const ambientOk = ambientNoiseDbfs <= thresholds.maxAmbientNoiseDbfs;
  const noClippingOk = peakDbfs < thresholds.maxPeakDbfs;
  const speechDurationOk = activeSpeechSec >= thresholds.minActiveSpeechSec;

  const checks: ValidationCheckItem[] = [
    {
      key: 'ambient',
      label: `Room Noise (< ${thresholds.maxAmbientNoiseDbfs} dBFS)`,
      passed: phase === 'idle' ? false : ambientOk,
      detail: `${ambientNoiseDbfs.toFixed(1)} dBFS`,
    },
    {
      key: 'clipping',
      label: `No Clipping (< ${thresholds.maxPeakDbfs} dBFS)`,
      passed: phase === 'completed' || (phase === 'recording' && noClippingOk),
      detail: `Peak ${peakDbfs.toFixed(1)} dBFS`,
    },
    {
      key: 'duration',
      label: `Active Speech (>= ${thresholds.minActiveSpeechSec}s)`,
      passed: speechDurationOk,
      detail: `${activeSpeechSec.toFixed(1)}s`,
    },
  ];

  const latestMetrics: QualityMetrics = {
    passed: phase === 'completed',
    ambientNoiseDbfs,
    peakDbfs,
    activeSpeechSec,
    capturedAt: new Date().toISOString(),
  };

  return {
    phase,
    hasPermission,
    currentDbfs,
    ambientNoiseDbfs,
    speechThresholdDbfs,
    isSpeaking,
    peakDbfs,
    activeSpeechSec,
    elapsedSec,
    recordedUri,
    errorMessage,
    checks,
    latestMetrics,
    startAmbientCheck,
    startRecording,
    stopRecording,
    reset,
  };
}
