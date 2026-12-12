import { requireOptionalNativeModule } from 'expo-modules-core';

export interface FingertipPoint {
  index: number; // 4=thumb, 8=index, 12=middle, 16=ring, 20=pinky
  x: number;
  y: number;
  z: number;
}

export interface DetectedHand {
  handedness: 'Left' | 'Right' | 'Unknown';
  fingertips: FingertipPoint[];
}

export interface NativeMediaPipeAnalysis {
  handsCount: number;
  hands: DetectedHand[];
  faceDetected: boolean;
  jawOpenScore: number;
  lipSeparationNorm: number;
  mouthCentered: boolean;
  brightnessMean: number;
  sharpnessScore: number;
  glareRatio: number;
}

interface BiomarkerMediapipeNativeModule {
  analyzeCapture: (imagePath: string) => Promise<NativeMediaPipeAnalysis>;
}

const NativeModule =
  requireOptionalNativeModule<BiomarkerMediapipeNativeModule>('BiomarkerMediapipe');

export function isNativeMediaPipeAvailable(): boolean {
  return NativeModule !== null;
}

export async function analyzeCaptureWithMediaPipe(
  imagePath: string
): Promise<NativeMediaPipeAnalysis | null> {
  if (!NativeModule) return null;
  return NativeModule.analyzeCapture(imagePath);
}
