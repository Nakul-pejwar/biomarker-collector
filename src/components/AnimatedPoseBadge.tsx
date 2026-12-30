import React, { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { SHAPLY_COLORS } from '../theme/shaplyTheme';

export type PoseStepKey = 'eight_fingers' | 'both_thumbs' | 'tongue' | 'voice';

const POSE_IMAGES: Record<PoseStepKey, number> = {
  eight_fingers: require('../../assets/poses/pose_8_fingers.png'),
  both_thumbs: require('../../assets/poses/pose_both_thumbs.png'),
  tongue: require('../../assets/poses/pose_tongue.png'),
  voice: require('../../assets/poses/pose_voice.png'),
};

interface AnimatedPoseBadgeProps {
  pose: PoseStepKey;
  size?: number;
  highlightGreen?: boolean;
}

export const AnimatedPoseBadge: React.FC<AnimatedPoseBadgeProps> = ({
  pose,
  size = 58,
  highlightGreen = false,
}) => {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.07],
  });

  const ringColor = highlightGreen ? SHAPLY_COLORS.green : SHAPLY_COLORS.primary;

  return (
    <View style={[styles.wrapper, { width: size + 8, height: size + 8 }]}>
      <Animated.View
        style={[
          styles.ring,
          {
            width: size + 6,
            height: size + 6,
            borderRadius: (size + 6) / 2,
            borderColor: ringColor,
            transform: [{ scale }],
          },
        ]}
      />
      <Image
        source={POSE_IMAGES[pose]}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
        }}
        resizeMode="cover"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 2,
    opacity: 0.85,
  },
});
