import React from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { HandCaptureView } from '../components/HandCaptureView';
import { RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'LeftHand'>;

export const LeftHandScreen: React.FC<Props> = ({ navigation, route }) => {
  const isRetake = route.params?.isRetake ?? false;

  return (
    <HandCaptureView
      expectedHand="Left"
      onComplete={() => {
        if (isRetake) {
          navigation.navigate('SessionReview');
        } else {
          navigation.navigate('RightHand');
        }
      }}
    />
  );
};
