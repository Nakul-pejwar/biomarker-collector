import React from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { HandCaptureView } from '../components/HandCaptureView';
import { RootStackParamList } from '../types/session';

type Props = NativeStackScreenProps<RootStackParamList, 'RightHand'>;

export const RightHandScreen: React.FC<Props> = ({ navigation, route }) => {
  const isRetake = route.params?.isRetake ?? false;

  return (
    <HandCaptureView
      expectedHand="Right"
      onComplete={() => {
        if (isRetake) {
          navigation.navigate('SessionReview');
        } else {
          navigation.navigate('TongueCapture');
        }
      }}
    />
  );
};
