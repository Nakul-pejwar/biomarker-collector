import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface AudioWaveformMeterProps {
  currentDbfs: number;
  ambientLimitDbfs: number;
  clippingLimitDbfs: number;
}

export const AudioWaveformMeter: React.FC<AudioWaveformMeterProps> = ({
  currentDbfs,
  ambientLimitDbfs,
  clippingLimitDbfs,
}) => {
  // Map -60 dBFS .. 0 dBFS to 0% .. 100%
  const clamped = Math.max(-60, Math.min(0, currentDbfs));
  const fillPct = Math.round(((clamped + 60) / 60) * 100);
  const ambientMarkerPct = Math.round(((ambientLimitDbfs + 60) / 60) * 100);

  const isClipping = currentDbfs >= clippingLimitDbfs;
  const barColor = isClipping
    ? '#EF4444'
    : currentDbfs > ambientLimitDbfs
      ? '#22C55E'
      : '#38BDF8';

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Live Input Level</Text>
        <Text style={[styles.value, isClipping && styles.clipText]}>
          {currentDbfs.toFixed(1)} dBFS
        </Text>
      </View>

      <View style={styles.meterTrack}>
        <View
          style={[styles.meterFill, { width: `${fillPct}%`, backgroundColor: barColor }]}
        />
        <View style={[styles.thresholdMarker, { left: `${ambientMarkerPct}%` }]} />
      </View>

      <View style={styles.scaleRow}>
        <Text style={styles.scaleLabel}>-60 dB (Quiet)</Text>
        <Text style={styles.scaleLabel}>Floor {ambientLimitDbfs} dB</Text>
        <Text style={styles.scaleLabel}>0 dB (Clip)</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#1E293B',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  value: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '700',
  },
  clipText: {
    color: '#FCA5A5',
  },
  meterTrack: {
    height: 16,
    backgroundColor: '#0F172A',
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  meterFill: {
    height: '100%',
    borderRadius: 8,
  },
  thresholdMarker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#FBBF24',
  },
  scaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  scaleLabel: {
    color: '#94A3B8',
    fontSize: 11,
  },
});
