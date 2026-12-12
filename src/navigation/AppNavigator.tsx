import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthScreen } from '../screens/1_AuthScreen';
import { HomeDashboardScreen } from '../screens/2_HomeDashboardScreen';
import { ParticipantSetupScreen } from '../screens/3_ParticipantSetupScreen';
import { LeftHandScreen } from '../screens/4_LeftHandScreen';
import { RightHandScreen } from '../screens/5_RightHandScreen';
import { TongueCaptureScreen } from '../screens/6_TongueCaptureScreen';
import { VoiceCaptureScreen } from '../screens/7_VoiceCaptureScreen';
import { SessionReviewScreen } from '../screens/8_SessionReviewScreen';
import { UploadCompleteScreen } from '../screens/9_UploadCompleteScreen';
import { KioskCaptureScreen } from '../screens/KioskCaptureScreen';
import { KioskQueueScreen } from '../screens/KioskQueueScreen';
import { OperatorDashboardScreen } from '../screens/OperatorDashboardScreen';
import { RoleSelectScreen } from '../screens/RoleSelectScreen';
import { RootStackParamList } from '../types/session';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const AppNavigator: React.FC = () => {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Auth"
        screenOptions={{
          headerStyle: { backgroundColor: '#0D0D11' },
          headerTintColor: '#F8FAFC',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: '#0D0D11' },
        }}
      >
        <Stack.Screen
          name="Auth"
          component={AuthScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="RoleSelect"
          component={RoleSelectScreen}
          options={{ title: 'Device Role', headerBackVisible: false }}
        />
        <Stack.Screen
          name="OperatorDashboard"
          component={OperatorDashboardScreen}
          options={{ title: 'Operator Console', headerBackVisible: false }}
        />
        <Stack.Screen
          name="KioskQueue"
          component={KioskQueueScreen}
          options={{ title: 'Kiosk Queue', headerBackVisible: false }}
        />
        <Stack.Screen
          name="KioskCapture"
          component={KioskCaptureScreen}
          options={{ title: 'Guided Capture', headerBackVisible: false }}
        />
        <Stack.Screen
          name="HomeDashboard"
          component={HomeDashboardScreen}
          options={{ title: 'Dashboard', headerBackVisible: false }}
        />
        <Stack.Screen
          name="ParticipantSetup"
          component={ParticipantSetupScreen}
          options={{ title: 'Participant Setup' }}
        />
        <Stack.Screen
          name="LeftHand"
          component={LeftHandScreen}
          options={{ title: 'Step 1: Left Hand Nails' }}
        />
        <Stack.Screen
          name="RightHand"
          component={RightHandScreen}
          options={{ title: 'Step 2: Right Hand Nails' }}
        />
        <Stack.Screen
          name="TongueCapture"
          component={TongueCaptureScreen}
          options={{ title: 'Step 3: Tongue Capture' }}
        />
        <Stack.Screen
          name="VoiceCapture"
          component={VoiceCaptureScreen}
          options={{ title: 'Step 4: Voice Capture' }}
        />
        <Stack.Screen
          name="SessionReview"
          component={SessionReviewScreen}
          options={{ title: 'Session Review' }}
        />
        <Stack.Screen
          name="UploadComplete"
          component={UploadCompleteScreen}
          options={{ title: 'Sync Complete', headerBackVisible: false }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
};
