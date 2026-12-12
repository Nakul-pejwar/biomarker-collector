import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import {
  Camera,
  useCameraDevice,
  useCameraFormat,
  useCameraPermission,
} from 'react-native-vision-camera';
import { useSession } from '../context/SessionContext';
import { useHandNailValidator } from '../hooks/useHandNailValidator';
import { persistSessionMedia } from '../services/localQueueService';
import { analyzePhotoQuality, FrameQualityMetrics } from '../utils/frameQuality';
import { CameraGuideOverlay } from './CameraGuideOverlay';
import { CapturePreviewModal } from './CapturePreviewModal';
import { QualityStatusPill } from './QualityStatusPill';

interface HandCaptureViewProps {
  expectedHand: 'Left' | 'Right';
  onComplete: () => void;
}

export const HandCaptureView: React.FC<HandCaptureViewProps> = ({
  expectedHand,
  onComplete,
}) => {
  const isFocused = useIsFocused();
  const { activeSession, thresholds, setModalityAsset } = useSession();
  const { hasPermission, requestPermission } = useCameraPermission();
  const [cameraPosition, setCameraPosition] = useState<'back' | 'front'>('back');
  const [torchOn, setTorchOn] = useState(activeSession?.mode === 'operator');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [handConfirmed, setHandConfirmed] = useState(true);
  const [capturedMetrics, setCapturedMetrics] = useState<FrameQualityMetrics | null>(null);

  const cameraRef = useRef<Camera | null>(null);
  const device = useCameraDevice(cameraPosition);
  const format = useCameraFormat(device, [
    { photoResolution: { width: 1280, height: 720 } },
    { fps: 30 },
  ]);

  const validator = useHandNailValidator(expectedHand, thresholds.hand);

  useEffect(() => {
    if (!hasPermission) {
      void requestPermission();
    }
  }, [hasPermission, requestPermission]);

  const evaluateQuality = (m: FrameQualityMetrics | null): boolean => {
    if (!m) return false;
    const lightingOk =
      m.brightnessMean >= thresholds.hand.minBrightnessMean &&
      m.brightnessMean <= thresholds.hand.maxBrightnessMean &&
      m.glareRatio <= thresholds.hand.maxSpecularGlareRatio;
    const sharpnessOk = m.sharpnessScore >= thresholds.hand.minLaplacianVariance;
    return handConfirmed && lightingOk && sharpnessOk;
  };

  const triggerCapture = useCallback(async () => {
    if (!cameraRef.current) {
      const msg = 'Camera is not ready. Please wait for the preview to initialize.';
      console.error('[HandCaptureView] takePhoto aborted:', msg);
      setCameraError(msg);
      Alert.alert('Camera Not Ready', msg);
      return;
    }

    try {
      setCameraError(null);
      setIsAnalyzing(true);
      const photo = await cameraRef.current.takePhoto({
        flash: torchOn && cameraPosition === 'back' ? 'on' : 'off',
      });
      const uri = photo.path.startsWith('file://') ? photo.path : `file://${photo.path}`;
      const metrics = await analyzePhotoQuality(uri);

      setCapturedMetrics(metrics);
      validator.evaluateFrame({
        detectedHand: handConfirmed ? expectedHand : null,
        fingertipLandmarks: [],
        boundingBoxCoverage: handConfirmed ? 0.55 : 0,
        sharpnessScore: metrics.sharpnessScore,
        brightnessMean: metrics.brightnessMean,
        glareRatio: metrics.glareRatio,
      });

      setCapturedUri(uri);
      setShowPreview(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[HandCaptureView] takePhoto/analyze failed:', message, err);
      setCameraError(message);
      Alert.alert('Capture Failed', `Could not capture photo: ${message}`);
    } finally {
      setIsAnalyzing(false);
    }
  }, [cameraPosition, expectedHand, handConfirmed, torchOn, validator]);

  const startSelfTimer = () => {
    if (countdown !== null || isAnalyzing) return;
    let remaining = thresholds.hand.selfCaptureCountdownSec;
    setCountdown(remaining);

    const timer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(timer);
        setCountdown(null);
        void triggerCapture();
      } else {
        setCountdown(remaining);
      }
    }, 1000);
  };

  const handleConfirm = async (overrideReason?: string) => {
    if (!activeSession || !capturedUri) return;
    const modality = expectedHand === 'Left' ? 'leftHand' : 'rightHand';
    const filename = expectedHand === 'Left' ? 'left_nails.jpg' : 'right_nails.jpg';
    const persistedUri = await persistSessionMedia(
      activeSession.sessionId,
      capturedUri,
      filename
    );

    const passed = evaluateQuality(capturedMetrics);
    setModalityAsset(modality, {
      localUri: persistedUri,
      metrics: {
        ...validator.latestMetrics,
        passed: passed || Boolean(overrideReason),
        sharpnessScore: Math.round(capturedMetrics?.sharpnessScore ?? 0),
        brightnessMean: Math.round(capturedMetrics?.brightnessMean ?? 0),
        glareRatio: Number((capturedMetrics?.glareRatio ?? 0).toFixed(3)),
        overrideReason,
      },
    });
    setShowPreview(false);
    validator.resetHold();
    onComplete();
  };

  if (!hasPermission) {
    return (
      <View style={styles.centered}>
        <Text style={styles.infoText}>Camera permission is required for nail capture.</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
          <Text style={styles.btnText}>Grant Camera Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const previewPassed = evaluateQuality(capturedMetrics);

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
          torch={torchOn && cameraPosition === 'back' ? 'on' : 'off'}
          onError={(err) => {
            console.error('[HandCaptureView] Camera error:', err.code, err.message);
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
        <TouchableOpacity
          style={[styles.handToggle, !handConfirmed && styles.handToggleWarn]}
          onPress={() => setHandConfirmed((prev) => !prev)}
        >
          <Text style={styles.handToggleText}>
            {handConfirmed
              ? `Confirmed: Showing ${expectedHand.toUpperCase()} Hand`
              : `Wrong hand? Tap to confirm ${expectedHand.toUpperCase()} Hand`}
          </Text>
        </TouchableOpacity>
        {cameraError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{cameraError}</Text>
          </View>
        )}
      </View>

      <CameraGuideOverlay
        guideType={expectedHand === 'Left' ? 'left_hand' : 'right_hand'}
        allPassed={previewPassed}
        holdProgress={validator.holdProgress}
        hintText={`Place your ${expectedHand} hand flat inside the guide`}
      />

      {countdown !== null && (
        <View style={styles.countdownBadge}>
          <Text style={styles.countdownText}>{countdown}</Text>
        </View>
      )}

      <View style={styles.controlsBar}>
        <TouchableOpacity
          style={styles.smallBtn}
          onPress={() =>
            setCameraPosition((prev) => (prev === 'back' ? 'front' : 'back'))
          }
        >
          <Text style={styles.smallBtnText}>Flip Cam</Text>
        </TouchableOpacity>

        {activeSession?.mode === 'self' ? (
          <TouchableOpacity
            style={[
              styles.captureBtn,
              (!handConfirmed || isAnalyzing) && styles.captureBtnDisabled,
            ]}
            disabled={!handConfirmed || isAnalyzing}
            onPress={startSelfTimer}
          >
            <Text style={styles.captureText}>
              {isAnalyzing ? 'Analyzing...' : countdown ? `${countdown}s` : '3s Timer'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.captureBtn,
              (!handConfirmed || isAnalyzing) && styles.captureBtnDisabled,
            ]}
            disabled={!handConfirmed || isAnalyzing}
            onPress={() => {
              void triggerCapture();
            }}
          >
            <Text style={styles.captureText}>
              {isAnalyzing ? 'Analyzing...' : 'Capture Nails'}
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.smallBtn}
          onPress={() => setTorchOn((prev) => !prev)}
        >
          <Text style={styles.smallBtnText}>{torchOn ? 'Torch On' : 'Torch Off'}</Text>
        </TouchableOpacity>
      </View>

      <CapturePreviewModal
        visible={showPreview}
        title={`${expectedHand} Hand Nails`}
        imageUri={capturedUri}
        metrics={{
          ...validator.latestMetrics,
          passed: previewPassed,
          sharpnessScore: Math.round(capturedMetrics?.sharpnessScore ?? 0),
          brightnessMean: Math.round(capturedMetrics?.brightnessMean ?? 0),
          glareRatio: Number((capturedMetrics?.glareRatio ?? 0).toFixed(3)),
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
  handToggle: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignSelf: 'flex-start',
  },
  handToggleWarn: {
    borderColor: '#EF4444',
    backgroundColor: 'rgba(127, 29, 29, 0.9)',
  },
  handToggleText: { color: '#F8FAFC', fontSize: 12, fontWeight: '600' },
  errorBanner: {
    backgroundColor: 'rgba(127, 29, 29, 0.92)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 8,
    padding: 8,
  },
  errorBannerText: { color: '#FECACA', fontSize: 12, fontWeight: '600' },
  countdownBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '42%',
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#38BDF8',
  },
  countdownText: { color: '#FFFFFF', fontSize: 36, fontWeight: '800' },
  controlsBar: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  smallBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#475569',
  },
  smallBtnText: { color: '#F8FAFC', fontSize: 12, fontWeight: '600' },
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
