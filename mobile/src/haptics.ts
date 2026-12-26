import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

// Lagana vibracija telefona. Verzije aplikacije iz trgovina koje nemaju ovaj dodatak samo je preskoče (bez greške).
const quiet = (run: () => Promise<unknown>) => { try { run().catch(() => {}); } catch { /* nema dodatka */ } };

/** Dodir na tab ili izbor usluge i vremena. */
export function tapFeel() {
  if (Platform.OS === 'web') return;
  quiet(() => (Platform.OS === 'android' ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key) : Haptics.selectionAsync()));
}

/** Uspješno zakazan termin. */
export function successFeel() {
  if (Platform.OS === 'web') return;
  quiet(() => (Platform.OS === 'android' ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm) : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)));
}
