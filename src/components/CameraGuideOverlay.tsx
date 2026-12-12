import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

interface CameraGuideOverlayProps {
  guideType: 'left_hand' | 'right_hand' | 'both_hands' | 'eight_fingers' | 'both_thumbs' | 'tongue';
  allPassed: boolean;
  holdProgress: number; // 0..1
  hintText: string;
}

export const CameraGuideOverlay: React.FC<CameraGuideOverlayProps> = ({
  guideType,
  allPassed,
  holdProgress,
  hintText,
}) => {
  const strokeColor = allPassed ? '#22C55E' : '#FBBF24';

  return (
    <View pointerEvents="none" style={styles.container}>
      <Svg width="100%" height="100%" viewBox="0 0 300 420">
        {guideType === 'tongue' ? (
          <>
            {/* Neutral white-balance reference ring + mouth oval */}
            <Ellipse
              cx="150"
              cy="205"
              rx="85"
              ry="105"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeDasharray="6 6"
              fill="none"
              opacity={0.7}
            />
            <Ellipse
              cx="150"
              cy="225"
              rx="52"
              ry="42"
              stroke={strokeColor}
              strokeWidth="3.5"
              fill="none"
            />
          </>
        ) : guideType === 'eight_fingers' ? (
          <>
            {/* Wide frame for 8 fingers side-by-side (thumbs tucked) */}
            <Rect
              x="16"
              y="90"
              width="268"
              height="240"
              rx="20"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeDasharray="8 6"
              fill="none"
            />
            {/* Left hand 4 fingers (pinky -> index) */}
            <Circle cx="42" cy="195" r="11" stroke={strokeColor} strokeWidth="2.2" fill="none" />
            <Circle cx="72" cy="145" r="11" stroke={strokeColor} strokeWidth="2.2" fill="none" />
            <Circle cx="102" cy="122" r="11" stroke={strokeColor} strokeWidth="2.2" fill="none" />
            <Circle cx="132" cy="148" r="11" stroke={strokeColor} strokeWidth="2.2" fill="none" />
            {/* Right hand 4 fingers (index -> pinky) */}
            <Circle cx="168" cy="148" r="11" stroke={strokeColor} strokeWidth="2.2" fill="none" />
            <Circle cx="198" cy="122" r="11" stroke={strokeColor} strokeWidth="2.2" fill="none" />
            <Circle cx="228" cy="145" r="11" stroke={strokeColor} strokeWidth="2.2" fill="none" />
            <Circle cx="258" cy="195" r="11" stroke={strokeColor} strokeWidth="2.2" fill="none" />
          </>
        ) : guideType === 'both_thumbs' ? (
          <>
            {/* Centered frame for both thumbs side-by-side */}
            <Rect
              x="70"
              y="120"
              width="160"
              height="180"
              rx="22"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeDasharray="8 6"
              fill="none"
            />
            <Circle cx="122" cy="195" r="18" stroke={strokeColor} strokeWidth="2.5" fill="none" />
            <Circle cx="178" cy="195" r="18" stroke={strokeColor} strokeWidth="2.5" fill="none" />
          </>
        ) : guideType === 'both_hands' ? (
          <>
            {/* Wide frame for both hands side-by-side */}
            <Rect
              x="14"
              y="85"
              width="272"
              height="250"
              rx="20"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeDasharray="8 6"
              fill="none"
            />
            {/* Left hand 5 fingertips */}
            <Circle cx="34" cy="210" r="9" stroke={strokeColor} strokeWidth="2" fill="none" />
            <Circle cx="52" cy="140" r="9" stroke={strokeColor} strokeWidth="2" fill="none" />
            <Circle cx="76" cy="124" r="9" stroke={strokeColor} strokeWidth="2" fill="none" />
            <Circle cx="100" cy="134" r="9" stroke={strokeColor} strokeWidth="2" fill="none" />
            <Circle cx="122" cy="158" r="9" stroke={strokeColor} strokeWidth="2" fill="none" />
            {/* Right hand 5 fingertips */}
            <Circle cx="266" cy="210" r="9" stroke={strokeColor} strokeWidth="2" fill="none" />
            <Circle cx="248" cy="140" r="9" stroke={strokeColor} strokeWidth="2" fill="none" />
            <Circle cx="224" cy="124" r="9" stroke={strokeColor} strokeWidth="2" fill="none" />
            <Circle cx="200" cy="134" r="9" stroke={strokeColor} strokeWidth="2" fill="none" />
            <Circle cx="178" cy="158" r="9" stroke={strokeColor} strokeWidth="2" fill="none" />
          </>
        ) : (
          <>
            {/* Hand bounding frame */}
            <Rect
              x="35"
              y="60"
              width="230"
              height="300"
              rx="24"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeDasharray="8 6"
              fill="none"
            />
            {/* 5 fingertip target circles (mirrored for Left vs Right) */}
            {guideType === 'left_hand' ? (
              <>
                <Circle cx="68" cy="215" r="14" stroke={strokeColor} strokeWidth="2.5" fill="none" />
                <Circle cx="102" cy="118" r="14" stroke={strokeColor} strokeWidth="2.5" fill="none" />
                <Circle cx="148" cy="96" r="14" stroke={strokeColor} strokeWidth="2.5" fill="none" />
                <Circle cx="194" cy="112" r="14" stroke={strokeColor} strokeWidth="2.5" fill="none" />
                <Circle cx="232" cy="150" r="14" stroke={strokeColor} strokeWidth="2.5" fill="none" />
                <Path
                  d="M72 228 L98 295 L205 295 L228 166"
                  stroke={strokeColor}
                  strokeWidth="2"
                  fill="none"
                  opacity={0.5}
                />
              </>
            ) : (
              <>
                <Circle cx="232" cy="215" r="14" stroke={strokeColor} strokeWidth="2.5" fill="none" />
                <Circle cx="198" cy="118" r="14" stroke={strokeColor} strokeWidth="2.5" fill="none" />
                <Circle cx="152" cy="96" r="14" stroke={strokeColor} strokeWidth="2.5" fill="none" />
                <Circle cx="106" cy="112" r="14" stroke={strokeColor} strokeWidth="2.5" fill="none" />
                <Circle cx="68" cy="150" r="14" stroke={strokeColor} strokeWidth="2.5" fill="none" />
                <Path
                  d="M228 228 L202 295 L95 295 L72 166"
                  stroke={strokeColor}
                  strokeWidth="2"
                  fill="none"
                  opacity={0.5}
                />
              </>
            )}
          </>
        )}
      </Svg>

      <View style={styles.footer}>
        <Text style={[styles.hintText, allPassed && styles.hintTextReady]}>
          {allPassed ? 'Hold steady... Auto-capturing' : hintText}
        </Text>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.round(holdProgress * 100)}%` },
            ]}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 110,
    width: '82%',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  hintText: {
    color: '#FDE68A',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  hintTextReady: {
    color: '#86EFAC',
  },
  progressTrack: {
    width: '100%',
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#22C55E',
  },
});
