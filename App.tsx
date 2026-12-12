import React, { useEffect } from 'react';
import { AudioModule, setAudioModeAsync } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Camera } from 'react-native-vision-camera';
import { SessionProvider } from './src/context/SessionContext';
import { AppNavigator } from './src/navigation/AppNavigator';

export default function App() {
  // Keep screen always awake while the app is open (essential for mounted Kiosk stand)
  useKeepAwake();

  useEffect(() => {
    void (async () => {
      try {
        const camStatus = Camera.getCameraPermissionStatus();
        if (camStatus !== 'granted') {
          await Camera.requestCameraPermission();
        }
        const micStatus = await AudioModule.getRecordingPermissionsAsync();
        if (!micStatus.granted) {
          const req = await AudioModule.requestRecordingPermissionsAsync();
          if (req.granted) {
            await setAudioModeAsync({
              allowsRecording: true,
              playsInSilentMode: true,
            });
          }
        }
      } catch (err) {
        console.warn('[App] Startup permission request error:', err);
      }
    })();
  }, []);

  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="light" />
        <AppNavigator />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
