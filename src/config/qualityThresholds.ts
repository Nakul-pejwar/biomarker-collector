export const PHONATION_SCRIPT = ['हा', 'स', 'ई', 'ऊ', 'अं'] as const;

export interface QualityThresholds {
  version: string;
  hand: {
    minLaplacianVariance: number;
    minBrightnessMean: number;
    maxBrightnessMean: number;
    maxSpecularGlareRatio: number;
    minHandBoxCoverage: number;
    maxHandBoxCoverage: number;
    holdGreenMs: number;
    selfCaptureCountdownSec: number;
  };
  tongue: {
    minJawOpenScore: number;
    minLipSeparationNorm: number;
    minLaplacianVariance: number;
    minBrightnessMean: number;
    maxBrightnessMean: number;
    holdGreenMs: number;
  };
  voice: {
    ambientCheckDurationMs: number;
    maxAmbientNoiseDbfs: number;
    maxPeakDbfs: number;
    minActiveSpeechSec: number;
    targetRecordDurationSec: number;
    phonationDurationSec: number;
    phonationRounds: number;
    speechThresholdOffsetDb: number;
    sampleRateHz: number;
  };
}

export const DEFAULT_QUALITY_THRESHOLDS: QualityThresholds = {
  version: '1.0.0',
  hand: {
    minLaplacianVariance: 85,
    minBrightnessMean: 65,
    maxBrightnessMean: 215,
    maxSpecularGlareRatio: 0.08,
    minHandBoxCoverage: 0.45,
    maxHandBoxCoverage: 0.75,
    holdGreenMs: 1000,
    selfCaptureCountdownSec: 3,
  },
  tongue: {
    minJawOpenScore: 0.22,
    minLipSeparationNorm: 0.025,
    minLaplacianVariance: 75,
    minBrightnessMean: 70,
    maxBrightnessMean: 220,
    holdGreenMs: 1000,
  },
  voice: {
    ambientCheckDurationMs: 1500,
    maxAmbientNoiseDbfs: -28,
    maxPeakDbfs: -0.5,
    minActiveSpeechSec: 20.0,
    targetRecordDurationSec: 45,
    phonationDurationSec: 3,
    phonationRounds: 3,
    speechThresholdOffsetDb: 6,
    sampleRateHz: 16000,
  },
};

/**
 * Fetches remote quality thresholds if a config endpoint is configured.
 * Falls back safely to DEFAULT_QUALITY_THRESHOLDS when offline.
 */
export async function fetchRemoteThresholds(
  endpointUrl?: string
): Promise<QualityThresholds> {
  if (!endpointUrl) {
    return DEFAULT_QUALITY_THRESHOLDS;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const response = await fetch(endpointUrl, { signal: controller.signal });
    clearTimeout(timer);

    if (!response.ok) {
      return DEFAULT_QUALITY_THRESHOLDS;
    }

    const remote = (await response.json()) as Partial<QualityThresholds>;
    return {
      version: remote.version ?? DEFAULT_QUALITY_THRESHOLDS.version,
      hand: { ...DEFAULT_QUALITY_THRESHOLDS.hand, ...(remote.hand ?? {}) },
      tongue: { ...DEFAULT_QUALITY_THRESHOLDS.tongue, ...(remote.tongue ?? {}) },
      voice: { ...DEFAULT_QUALITY_THRESHOLDS.voice, ...(remote.voice ?? {}) },
    };
  } catch {
    return DEFAULT_QUALITY_THRESHOLDS;
  }
}
