import React, { useState } from 'react';
import {
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { QualityMetrics } from '../types/session';

interface CapturePreviewModalProps {
  visible: boolean;
  title: string;
  imageUri: string | null;
  metrics: QualityMetrics;
  allowOperatorOverride?: boolean;
  onRetake: () => void;
  onConfirm: (overrideReason?: string) => void;
}

export const CapturePreviewModal: React.FC<CapturePreviewModalProps> = ({
  visible,
  title,
  imageUri,
  metrics,
  allowOperatorOverride = false,
  onRetake,
  onConfirm,
}) => {
  const [overrideReason, setOverrideReason] = useState('');
  const canConfirm = metrics.passed || (allowOperatorOverride && overrideReason.trim().length >= 3);

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{title}</Text>

          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="cover" />
          ) : (
            <View style={[styles.preview, styles.placeholder]}>
              <Text style={styles.placeholderText}>Captured Sample Ready</Text>
            </View>
          )}

          <View style={styles.metricsBox}>
            <Text style={styles.metricLine}>
              Quality Gate: {metrics.passed ? 'PASSED' : 'NEEDS RETAKE'}
            </Text>
            {metrics.sharpnessScore !== undefined && (
              <Text style={styles.metricLine}>Sharpness: {metrics.sharpnessScore}</Text>
            )}
            {metrics.brightnessMean !== undefined && (
              <Text style={styles.metricLine}>Brightness: {metrics.brightnessMean} / 255</Text>
            )}
            {metrics.glareRatio !== undefined && (
              <Text style={styles.metricLine}>
                Glare: {Math.round(metrics.glareRatio * 100)}%
              </Text>
            )}
            {metrics.jawOpenScore !== undefined && (
              <Text style={styles.metricLine}>Jaw Open: {metrics.jawOpenScore}</Text>
            )}
          </View>

          {!metrics.passed && allowOperatorOverride && (
            <TextInput
              style={styles.overrideInput}
              placeholder="Operator override reason (min 3 chars)"
              placeholderTextColor="#64748B"
              value={overrideReason}
              onChangeText={setOverrideReason}
            />
          )}

          <View style={styles.actions}>
            <TouchableOpacity style={styles.retakeBtn} onPress={onRetake}>
              <Text style={styles.retakeText}>Retake</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.confirmBtn, !canConfirm && styles.disabledBtn]}
              disabled={!canConfirm}
              onPress={() => onConfirm(overrideReason.trim() || undefined)}
            >
              <Text style={styles.confirmText}>Use Capture</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.8)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    borderTopWidth: 1,
    borderColor: '#334155',
  },
  title: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  preview: {
    width: '100%',
    height: 240,
    borderRadius: 12,
    backgroundColor: '#1E293B',
    marginBottom: 12,
  },
  placeholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: {
    color: '#94A3B8',
    fontSize: 14,
  },
  metricsBox: {
    backgroundColor: '#1E293B',
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
    gap: 4,
  },
  metricLine: {
    color: '#E2E8F0',
    fontSize: 13,
  },
  overrideInput: {
    backgroundColor: '#1E293B',
    color: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#475569',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  retakeBtn: {
    flex: 1,
    backgroundColor: '#334155',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  retakeText: {
    color: '#F8FAFC',
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 1,
    backgroundColor: '#16A34A',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  disabledBtn: {
    opacity: 0.45,
  },
  confirmText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
