import { File } from 'expo-file-system';
import jpeg from 'jpeg-js';

export interface FrameQualityMetrics {
  brightnessMean: number;
  sharpnessScore: number;
  glareRatio: number;
  skinRatio: number;
  fingerPeakCount: number;
  maxBlobWidthRatio: number;
}

/**
 * Decodes a captured JPEG photo in pure JS and computes real pixel metrics.
 * Handles Android landscape-raw sensor buffers (width > height) where EXIF
 * rotation is not applied by jpeg-js, projecting across the true screen-horizontal
 * axis to count separated fingers and reject wide blobs like a face or palm.
 */
export async function analyzePhotoQuality(fileUri: string): Promise<FrameQualityMetrics> {
  const file = new File(fileUri);
  const bytes = await file.bytes();
  const decoded = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 256 });

  const { width, height, data } = decoded;
  if (width <= 8 || height <= 8) {
    return {
      brightnessMean: 0,
      sharpnessScore: 0,
      glareRatio: 0,
      skinRatio: 0,
      fingerPeakCount: 0,
      maxBlobWidthRatio: 0,
    };
  }

  const startX = Math.floor(width * 0.1);
  const endX = Math.floor(width * 0.9);
  const startY = Math.floor(height * 0.1);
  const endY = Math.floor(height * 0.9);
  const step = 4;

  const isSkinAt = (px: number, py: number): { luma: number; skin: boolean } => {
    const idx = (py * width + px) * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const skin = cb >= 70 && cb <= 132 && cr >= 128 && cr <= 178 && luma >= 35;
    return { luma, skin };
  };

  let sumLuma = 0;
  let glareCount = 0;
  let skinCount = 0;
  let sampleCount = 0;
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;

  for (let y = startY; y < endY - step; y += step) {
    for (let x = startX; x < endX - step; x += step) {
      const { luma: c, skin } = isSkinAt(x, y);
      sumLuma += c;
      if (c >= 245) glareCount += 1;
      if (skin) skinCount += 1;
      sampleCount += 1;

      if (x >= startX + step && y >= startY + step) {
        const up = isSkinAt(x, y - step).luma;
        const down = isSkinAt(x, y + step).luma;
        const left = isSkinAt(x - step, y).luma;
        const right = isSkinAt(x + step, y).luma;
        const lap = 4 * c - up - down - left - right;
        lapSum += lap;
        lapSqSum += lap * lap;
        lapCount += 1;
      }
    }
  }

  // Helper to project skin along one axis and count separated finger peaks
  const measureAxis = (alongX: boolean): { peaks: number; maxWidthRatio: number } => {
    const numBins = 64;
    const fractions: number[] = [];

    if (alongX) {
      const binSize = (endX - startX) / numBins;
      const bandA = Math.floor(height * 0.25);
      const bandB = Math.floor(height * 0.75);
      for (let i = 0; i < numBins; i++) {
        const cx = Math.floor(startX + (i + 0.5) * binSize);
        let s = 0;
        let tot = 0;
        for (let y = bandA; y < bandB; y += step) {
          if (isSkinAt(cx, y).skin) s += 1;
          tot += 1;
        }
        fractions.push(tot > 0 ? s / tot : 0);
      }
    } else {
      const binSize = (endY - startY) / numBins;
      const bandA = Math.floor(width * 0.25);
      const bandB = Math.floor(width * 0.75);
      for (let i = 0; i < numBins; i++) {
        const cy = Math.floor(startY + (i + 0.5) * binSize);
        let s = 0;
        let tot = 0;
        for (let x = bandA; x < bandB; x += step) {
          if (isSkinAt(x, cy).skin) s += 1;
          tot += 1;
        }
        fractions.push(tot > 0 ? s / tot : 0);
      }
    }

    let peaks = 0;
    let inPeak = false;
    let curCols = 0;
    let maxCols = 0;

    for (let i = 0; i < numBins; i++) {
      const f = fractions[i];
      if (!inPeak && f >= 0.25) {
        inPeak = true;
        peaks += 1;
        curCols = 1;
      } else if (inPeak) {
        if (f >= 0.16) {
          curCols += 1;
        } else {
          if (curCols > maxCols) maxCols = curCols;
          inPeak = false;
          curCols = 0;
        }
      }
    }
    if (inPeak && curCols > maxCols) maxCols = curCols;

    return {
      peaks,
      maxWidthRatio: (maxCols / numBins) * 0.8,
    };
  };

  // Android raw JPEG is often landscape (width > height) even in portrait mode;
  // check the true screen-horizontal axis (Y when width > height, X otherwise)
  const primary = measureAxis(height >= width);
  const fingerPeakCount = primary.peaks;
  const maxBlobWidthRatio = primary.maxWidthRatio;

  if (sampleCount === 0 || lapCount === 0) {
    return {
      brightnessMean: 0,
      sharpnessScore: 0,
      glareRatio: 0,
      skinRatio: 0,
      fingerPeakCount: 0,
      maxBlobWidthRatio: 0,
    };
  }

  const brightnessMean = sumLuma / sampleCount;
  const glareRatio = glareCount / sampleCount;
  const skinRatio = skinCount / sampleCount;
  const lapMean = lapSum / lapCount;
  const sharpnessScore = Math.max(0, lapSqSum / lapCount - lapMean * lapMean);

  return {
    brightnessMean,
    sharpnessScore,
    glareRatio,
    skinRatio,
    fingerPeakCount,
    maxBlobWidthRatio,
  };
}
