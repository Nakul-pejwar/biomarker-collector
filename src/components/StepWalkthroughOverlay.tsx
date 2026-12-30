import React, { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { SHAPLY_COLORS } from '../theme/shaplyTheme';

export type WalkthroughStepKey = 'eight_fingers' | 'both_thumbs' | 'tongue' | 'voice';

interface StepMeta {
  stepNum: number;
  title: string;
  image: number;
}

const STEP_META: Record<WalkthroughStepKey, StepMeta> = {
  eight_fingers: {
    stepNum: 1,
    title: 'Show 8 Fingers',
    image: require('../../assets/poses/pose_8_fingers.png'),
  },
  both_thumbs: {
    stepNum: 2,
    title: 'Show Both Thumbs',
    image: require('../../assets/poses/pose_both_thumbs.png'),
  },
  tongue: {
    stepNum: 3,
    title: 'Show Your Tongue',
    image: require('../../assets/poses/pose_tongue.png'),
  },
  voice: {
    stepNum: 4,
    title: 'Voice Phonation',
    image: require('../../assets/poses/pose_voice.png'),
  },
};

interface StepWalkthroughOverlayProps {
  step: WalkthroughStepKey;
  durationMs?: number;
}

export const StepWalkthroughOverlay: React.FC<StepWalkthroughOverlayProps> = ({
  step,
  durationMs = 5000,
}) => {
  const meta = STEP_META[step];
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const barAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fadeAnim.setValue(0);
    barAnim.setValue(0);
    pulseAnim.setValue(0.96);

    Animated.parallel([
      Animated.spring(fadeAnim, {
        toValue: 1,
        useNativeDriver: true,
        friction: 7,
      }),
      Animated.timing(barAnim, {
        toValue: 1,
        duration: durationMs,
        useNativeDriver: false,
      }),
    ]).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.97,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    return () => pulseLoop.stop();
  }, [barAnim, durationMs, fadeAnim, pulseAnim, step]);

  const barWidth = barAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View pointerEvents="none" style={styles.backdrop}>
      <Animated.View
        style={[
          styles.content,
          {
            opacity: fadeAnim,
            transform: [{ scale: pulseAnim }],
          },
        ]}
      >
        <Image source={meta.image} style={styles.heroImage} resizeMode="contain" />

        <Text style={styles.title}>{meta.title}</Text>

        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, { width: barWidth }]} />
        </View>

        <View style={styles.dotsRow}>
          {[1, 2, 3, 4].map((n) => (
            <View
              key={n}
              style={[styles.dot, n === meta.stepNum && styles.dotActive]}
            />
          ))}
        </View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(13, 13, 17, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    zIndex: 50,
  },
  content: {
    width: '100%',
    alignItems: 'center',
  },
  heroImage: {
    width: 190,
    height: 190,
    borderRadius: 32,
    marginBottom: 22,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 20,
  },
  progressTrack: {
    width: '80%',
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressFill: {
    height: '100%',
    backgroundColor: SHAPLY_COLORS.primary,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  dotActive: {
    width: 22,
    backgroundColor: SHAPLY_COLORS.primary,
  },
});
