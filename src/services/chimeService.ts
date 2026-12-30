import { createAudioPlayer } from 'expo-audio';

const SUCCESS_CHIME = require('../../assets/audio/chime_success.wav');
const COMPLETE_CHIME = require('../../assets/audio/chime_complete.wav');

export function playSuccessChime(): void {
  try {
    const player = createAudioPlayer(SUCCESS_CHIME);
    player.play();
    setTimeout(() => {
      try {
        player.remove();
      } catch {
        // Ignore cleanup errors
      }
    }, 1200);
  } catch {
    // Non-fatal if audio output is unavailable
  }
}

export function playCompleteChime(): void {
  try {
    const player = createAudioPlayer(COMPLETE_CHIME);
    player.play();
    setTimeout(() => {
      try {
        player.remove();
      } catch {
        // Ignore cleanup errors
      }
    }, 1800);
  } catch {
    // Non-fatal if audio output is unavailable
  }
}
