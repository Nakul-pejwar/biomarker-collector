import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ValidationCheckItem } from '../types/session';

interface QualityStatusPillProps {
  checks: ValidationCheckItem[];
}

export const QualityStatusPill: React.FC<QualityStatusPillProps> = ({ checks }) => {
  return (
    <View style={styles.container}>
      {checks.map((item) => (
        <View
          key={item.key}
          style={[styles.pill, item.passed ? styles.pillPass : styles.pillFail]}
        >
          <View
            style={[styles.dot, item.passed ? styles.dotPass : styles.dotFail]}
          />
          <Text style={styles.label}>
            {item.label}
            {item.detail ? ` • ${item.detail}` : ''}
          </Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillPass: {
    backgroundColor: 'rgba(22, 163, 74, 0.2)',
    borderColor: '#22C55E',
  },
  pillFail: {
    backgroundColor: 'rgba(220, 38, 38, 0.2)',
    borderColor: '#EF4444',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  dotPass: {
    backgroundColor: '#22C55E',
  },
  dotFail: {
    backgroundColor: '#EF4444',
  },
  label: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '600',
  },
});
