import { useCallback, useEffect, useRef, useState } from 'react';
import { QualityThresholds } from '../config/qualityThresholds';
import { QualityMetrics, ValidationCheckItem } from '../types/session';

export interface HandFrameObservation {
  detectedHand: 'Left' | 'Right' | null;
  fingertipLandmarks: number[][]; // Expected 5 points [x, y, z] for landmarks 4, 8, 12, 16, 20
  boundingBoxCoverage: number;    // 0..1 fraction of stencil area
  sharpnessScore: number;         // Laplacian variance
  brightnessMean: number;         // 0..255
  glareRatio: number;             // 0..1 saturated pixel ratio
}

export interface HandValidationState {
  checks: ValidationCheckItem[];
  allPassed: boolean;
  holdProgress: number;           // 0..1
  shouldAutoCapture: boolean;
  latestMetrics: QualityMetrics;
  evaluateFrame: (obs: HandFrameObservation) => void;
  resetHold: () => void;
}

export function useHandNailValidator(
  expectedHand: 'Left' | 'Right',
  thresholds: QualityThresholds['hand']
): HandValidationState {
  const [observation, setObservation] = useState<HandFrameObservation>({
    detectedHand: null,
    fingertipLandmarks: [],
    boundingBoxCoverage: 0,
    sharpnessScore: 0,
    brightnessMean: 0,
    glareRatio: 0,
  });

  const [holdProgress, setHoldProgress] = useState(0);
  const [shouldAutoCapture, setShouldAutoCapture] = useState(false);
  const greenSinceRef = useRef<number | null>(null);

  const handednessOk = observation.detectedHand === expectedHand;
  const fingertipsOk =
    observation.fingertipLandmarks.length === 5 &&
    observation.fingertipLandmarks.every(
      ([x, y]) => x >= 0.08 && x <= 0.92 && y >= 0.1 && y <= 0.9
    );
  const distanceOk =
    observation.boundingBoxCoverage >= thresholds.minHandBoxCoverage &&
    observation.boundingBoxCoverage <= thresholds.maxHandBoxCoverage;
  const sharpnessOk = observation.sharpnessScore >= thresholds.minLaplacianVariance;
  const lightingOk =
    observation.brightnessMean >= thresholds.minBrightnessMean &&
    observation.brightnessMean <= thresholds.maxBrightnessMean &&
    observation.glareRatio <= thresholds.maxSpecularGlareRatio;

  const allPassed =
    handednessOk && fingertipsOk && distanceOk && sharpnessOk && lightingOk;

  const checks: ValidationCheckItem[] = [
    {
      key: 'handedness',
      label: `Handedness (${expectedHand})`,
      passed: handednessOk,
      detail: observation.detectedHand
        ? `Detected: ${observation.detectedHand}`
        : 'No hand detected',
    },
    {
      key: 'fingertips',
      label: 'All 5 Fingertips Inside Guide',
      passed: fingertipsOk,
      detail: `${observation.fingertipLandmarks.length}/5 fingertips`,
    },
    {
      key: 'distance',
      label: 'Framing & Distance',
      passed: distanceOk,
      detail: `${Math.round(observation.boundingBoxCoverage * 100)}% coverage`,
    },
    {
      key: 'sharpness',
      label: 'Sharpness (No Blur)',
      passed: sharpnessOk,
      detail: `Laplacian ${Math.round(observation.sharpnessScore)}`,
    },
    {
      key: 'lighting',
      label: 'Lighting & Low Glare',
      passed: lightingOk,
      detail: `Glare ${Math.round(observation.glareRatio * 100)}%`,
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

  const evaluateFrame = useCallback((obs: HandFrameObservation) => {
    setObservation(obs);
  }, []);

  const resetHold = useCallback(() => {
    greenSinceRef.current = null;
    setHoldProgress(0);
    setShouldAutoCapture(false);
  }, []);

  const latestMetrics: QualityMetrics = {
    passed: allPassed,
    handedness: observation.detectedHand ?? expectedHand,
    sharpnessScore: Math.round(observation.sharpnessScore),
    brightnessMean: Math.round(observation.brightnessMean),
    glareRatio: Number(observation.glareRatio.toFixed(3)),
    landmarks: observation.fingertipLandmarks,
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
