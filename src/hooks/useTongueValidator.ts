import { useCallback, useEffect, useRef, useState } from 'react';
import { QualityThresholds } from '../config/qualityThresholds';
import { QualityMetrics, ValidationCheckItem } from '../types/session';

export interface TongueFrameObservation {
  faceDetected: boolean;
  jawOpenScore: number;         // MediaPipe jawOpen blendshape (0..1)
  lipSeparationNorm: number;    // Normalized distance between landmarks 13 & 14
  mouthCentered: boolean;       // Lower-face ROI inside oval guide
  sharpnessScore: number;       // Laplacian variance
  brightnessMean: number;       // 0..255
}

export interface TongueValidationState {
  checks: ValidationCheckItem[];
  allPassed: boolean;
  holdProgress: number;
  shouldAutoCapture: boolean;
  latestMetrics: QualityMetrics;
  evaluateFrame: (obs: TongueFrameObservation) => void;
  resetHold: () => void;
}

export function useTongueValidator(
  thresholds: QualityThresholds['tongue']
): TongueValidationState {
  const [observation, setObservation] = useState<TongueFrameObservation>({
    faceDetected: false,
    jawOpenScore: 0,
    lipSeparationNorm: 0,
    mouthCentered: false,
    sharpnessScore: 0,
    brightnessMean: 0,
  });

  const [holdProgress, setHoldProgress] = useState(0);
  const [shouldAutoCapture, setShouldAutoCapture] = useState(false);
  const greenSinceRef = useRef<number | null>(null);

  const mouthOpenOk =
    observation.faceDetected &&
    observation.jawOpenScore >= thresholds.minJawOpenScore &&
    observation.lipSeparationNorm >= thresholds.minLipSeparationNorm;

  const framingOk = observation.faceDetected && observation.mouthCentered;
  const sharpnessOk = observation.sharpnessScore >= thresholds.minLaplacianVariance;
  const lightingOk =
    observation.brightnessMean >= thresholds.minBrightnessMean &&
    observation.brightnessMean <= thresholds.maxBrightnessMean;

  const allPassed = mouthOpenOk && framingOk && sharpnessOk && lightingOk;

  const checks: ValidationCheckItem[] = [
    {
      key: 'mouth_open',
      label: 'Mouth Wide Open & Tongue Visible',
      passed: mouthOpenOk,
      detail: `jawOpen ${observation.jawOpenScore.toFixed(2)}`,
    },
    {
      key: 'framing',
      label: 'Lower Face Centered in Oval',
      passed: framingOk,
      detail: observation.mouthCentered ? 'Centered' : 'Align mouth in oval',
    },
    {
      key: 'sharpness',
      label: 'Sharpness (No Motion Blur)',
      passed: sharpnessOk,
      detail: `Laplacian ${Math.round(observation.sharpnessScore)}`,
    },
    {
      key: 'lighting',
      label: 'Even Illumination',
      passed: lightingOk,
      detail: `Brightness ${Math.round(observation.brightnessMean)}`,
    },
  ];

  useEffect(() => {
    if (!allPassed) {
      greenSinceRef.current = null;
      setHoldProgress(0);
      setShouldAutoCapture(false);
      return;
    }

    if (greenSinceRef.current === null) {
      greenSinceRef.current = Date.now();
    }

    const interval = setInterval(() => {
      if (greenSinceRef.current === null) return;
      const elapsed = Date.now() - greenSinceRef.current;
      const progress = Math.min(1, elapsed / thresholds.holdGreenMs);
      setHoldProgress(progress);
      if (progress >= 1) {
        setShouldAutoCapture(true);
      }
    }, 80);

    return () => clearInterval(interval);
  }, [allPassed, thresholds.holdGreenMs]);

  const evaluateFrame = useCallback((obs: TongueFrameObservation) => {
    setObservation(obs);
  }, []);

  const resetHold = useCallback(() => {
    greenSinceRef.current = null;
    setHoldProgress(0);
    setShouldAutoCapture(false);
  }, []);

  const latestMetrics: QualityMetrics = {
    passed: allPassed,
    jawOpenScore: Number(observation.jawOpenScore.toFixed(2)),
    sharpnessScore: Math.round(observation.sharpnessScore),
    brightnessMean: Math.round(observation.brightnessMean),
    capturedAt: new Date().toISOString(),
  };

  return {
    checks,
    allPassed,
    holdProgress,
    shouldAutoCapture,
    latestMetrics,
    evaluateFrame,
    resetHold,
  };
}
