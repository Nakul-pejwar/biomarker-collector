import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { analyzeCaptureWithMediaPipe } from '../../modules/biomarker-mediapipe';
import {
  Camera,
  useCameraDevice,
  useCameraFormat,
  useCameraPermission,
} from 'react-native-vision-camera';
import { CameraGuideOverlay } from '../components/CameraGuideOverlay';
import { CapturePreviewModal } from '../components/CapturePreviewModal';
import { QualityStatusPill } from '../components/QualityStatusPill';
import { useSession } from '../context/SessionContext';
import { useTongueValidator } from '../hooks/useTongueValidator';
import { persistSessionMedia } from '../services/localQueueService';
import { RootStackParamList } from '../types/session';
import { analyzePhotoQuality, FrameQualityMetrics } from '../utils/frameQuality';

type Props = NativeStackScreenProps<RootStackParamList, 'TongueCapture'>;

export const TongueCaptureScreen: React.FC<Props> = ({ navigation, route }) => {
  const isRetake = route.params?.isRetake ?? false;
  const isFocused = useIsFocused();
  const { activeSession, thresholds, setModalityAsset } = useSession();
  const { hasPermission, requestPermission } = useCameraPermission();

  const defaultPosition = activeSession?.mode === 'operator' ? 'back' : 'front';
  const [cameraPosition, setCameraPosition] = useState<'front' | 'back'>(defaultPosition);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedMetrics, setCapturedMetrics] = useState<FrameQualityMetrics | null>(null);
  const [lastJawOpen, setLastJawOpen] = useState<number>(0);
  const [lastFacePassed, setLastFacePassed] = useState(false);

  const cameraRef = useRef<Camera | null>(null);
  const device = useCameraDevice(cameraPosition);
  const format = useCameraFormat(device, [
    { photoResolution: { width: 1280, height: 720 } },
    { fps: 30 },
  ]);
  const validator = useTongueValidator(thresholds.tongue);

  useEffect(() => {
    if (!hasPermission) {
      void requestPermission();
    }
  }, [hasPermission, requestPermission]);

  const evaluateQuality = (m: FrameQualityMetrics | null, faceOk: boolean): boolean => {
    if (!m) return false;
    const lightingOk =
      m.brightnessMean >= thresholds.tongue.minBrightnessMean &&
      m.brightnessMean <= thresholds.tongue.maxBrightnessMean;
    const sharpnessOk = m.sharpnessScore >= thresholds.tongue.minLaplacianVariance;
    return faceOk && lightingOk && sharpnessOk;
  };

  const triggerCapture = useCallback(async () => {
    if (!cameraRef.current) {
      const msg = 'Camera is not ready. Please wait for the preview to initialize.';
      console.error('[TongueCaptureScreen] takePhoto aborted:', msg);
      setCameraError(msg);
      Alert.alert('Camera Not Ready', msg);
      return;
    }

    try {
      setCameraError(null);
      setIsAnalyzing(true);
      const photo = await cameraRef.current.takePhoto({
        flash: 'off',
      });
      const uri = photo.path.startsWith('file://') ? photo.path : `file://${photo.path}`;
      const metrics = await analyzePhotoQuality(uri);
      setCapturedMetrics(metrics);

      const pixelOk =
        metrics.brightnessMean >= thresholds.tongue.minBrightnessMean &&
        metrics.brightnessMean <= thresholds.tongue.maxBrightnessMean &&
        metrics.sharpnessScore >= thresholds.tongue.minLaplacianVariance;

      let faceDetected = false;
      let jawOpenScore = 0;
      let lipSeparationNorm = 0;
      let mouthCentered = false;

      const mp = await analyzeCaptureWithMediaPipe(uri);
      if (mp) {
        faceDetected = mp.faceDetected;
        jawOpenScore = mp.jawOpenScore;
        lipSeparationNorm = mp.lipSeparationNorm;
        mouthCentered = mp.mouthCentered;
      } else {
        faceDetected = pixelOk;
        jawOpenScore = pixelOk ? thresholds.tongue.minJawOpenScore : 0;
        lipSeparationNorm = pixelOk ? thresholds.tongue.minLipSeparationNorm : 0;
        mouthCentered = pixelOk;
      }

      const faceOk =
        faceDetected &&
        jawOpenScore >= thresholds.tongue.minJawOpenScore &&
        lipSeparationNorm >= thresholds.tongue.minLipSeparationNorm &&
        mouthCentered;

      setLastJawOpen(jawOpenScore);
      setLastFacePassed(faceOk);

      validator.evaluateFrame({
        faceDetected,
        jawOpenScore,
        lipSeparationNorm,
        mouthCentered,
        sharpnessScore: metrics.sharpnessScore,
        brightnessMean: metrics.brightnessMean,
      });

      setCapturedUri(uri);
      setShowPreview(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[TongueCaptureScreen] takePhoto/analyze failed:', message, err);
      setCameraError(message);
      Alert.alert('Capture Failed', `Could not capture photo: ${message}`);
    } finally {
      setIsAnalyzing(false);
    }
  }, [
    thresholds.tongue.maxBrightnessMean,
    thresholds.tongue.minBrightnessMean,
    thresholds.tongue.minJawOpenScore,
    thresholds.tongue.minLaplacianVariance,
    thresholds.tongue.minLipSeparationNorm,
    validator,
  ]);

  const handleConfirm = async (overrideReason?: string) => {
    if (!activeSession || !capturedUri) return;
    const persistedUri = await persistSessionMedia(
      activeSession.sessionId,
      capturedUri,
      'tongue.jpg'
    );
    const passed = evaluateQuality(capturedMetrics, lastFacePassed);
    setModalityAsset('tongue', {
      localUri: persistedUri,
      metrics: {
        ...validator.latestMetrics,
        passed: passed || Boolean(overrideReason),
        jawOpenScore: Number(lastJawOpen.toFixed(2)),
        sharpnessScore: Math.round(capturedMetrics?.sharpnessScore ?? 0),
        brightnessMean: Math.round(capturedMetrics?.brightnessMean ?? 0),
        overrideReason,
      },
    });
    setShowPreview(false);
    validator.resetHold();

    if (isRetake) {
      navigation.navigate('SessionReview');
    } else {
      navigation.navigate('VoiceCapture');
    }
  };

  if (!hasPermission) {
    return (
      <View style={styles.centered}>
        <Text style={styles.infoText}>Camera permission is required for tongue capture.</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
          <Text style={styles.btnText}>Grant Camera Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const previewPassed = evaluateQuality(capturedMetrics, lastFacePassed);

  return (
    <View style={styles.container}>
      {device ? (
        <Camera
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          device={device}
          format={format}
          isActive={isFocused && !showPreview}
          photo
          video={false}
          audio={false}
          onError={(err) => {
            console.error('[TongueCaptureScreen] Camera error:', err.code, err.message);
            setCameraError(`${err.code}: ${err.message}`);
          }}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.noCamFallback]}>
          <Text style={styles.infoText}>No camera device available</Text>
        </View>
      )}

      <View style={styles.topBar}>
        <QualityStatusPill checks={validator.checks} />
        {cameraError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{cameraError}</Text>
          </View>
        )}
      </View>

      <CameraGuideOverlay
        guideType="tongue"
        allPassed={previewPassed}
        holdProgress={validator.holdProgress}
        hintText="Open mouth wide & extend tongue inside the oval"
      />

      <View style={styles.controlsBar}>
        <TouchableOpacity
          style={styles.smallBtn}
          onPress={() =>
            setCameraPosition((prev) => (prev === 'front' ? 'back' : 'front'))
          }
        >
          <Text style={styles.smallBtnText}>Flip Cam</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.captureBtn, isAnalyzing && styles.captureBtnDisabled]}
          disabled={isAnalyzing}
          onPress={() => {
            void triggerCapture();
          }}
        >
          <Text style={styles.captureText}>
            {isAnalyzing ? 'Analyzing...' : 'Capture Tongue'}
          </Text>
        </TouchableOpacity>
      </View>

      <CapturePreviewModal
        visible={showPreview}
        title="Tongue Capture"
        imageUri={capturedUri}
        metrics={{
          ...validator.latestMetrics,
          passed: previewPassed,
          jawOpenScore: Number(lastJawOpen.toFixed(2)),
          sharpnessScore: Math.round(capturedMetrics?.sharpnessScore ?? 0),
          brightnessMean: Math.round(capturedMetrics?.brightnessMean ?? 0),
        }}
        allowOperatorOverride={activeSession?.mode === 'operator'}
        onRetake={() => {
          setShowPreview(false);
          validator.resetHold();
        }}
        onConfirm={handleConfirm}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' },
  centered: {
    flex: 1,
    backgroundColor: '#020617',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  noCamFallback: {
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoText: { color: '#CBD5E1', fontSize: 15, textAlign: 'center', marginBottom: 16 },
  primaryBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },
  btnText: { color: '#FFFFFF', fontWeight: '700' },
  topBar: {
    position: 'absolute',
    top: 16,
    left: 14,
    right: 14,
    gap: 8,
  },
  errorBanner: {
    backgroundColor: 'rgba(127, 29, 29, 0.92)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 8,
    padding: 8,
  },
  errorBannerText: { color: '#FECACA', fontSize: 12, fontWeight: '600' },
  controlsBar: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    flexDirection: 'row',
    gap: 10,
  },
  smallBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#475569',
  },
  smallBtnText: { color: '#F8FAFC', fontSize: 13, fontWeight: '600' },
  captureBtn: {
    flex: 1,
    backgroundColor: '#16A34A',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  captureBtnDisabled: {
    backgroundColor: '#475569',
    opacity: 0.75,
  },
  captureText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
