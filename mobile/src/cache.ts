import AsyncStorage from '@react-native-async-storage/async-storage';

// Podaci firme spremljeni na telefonu (brže otvaranje panela) brišu se pri odjavi.
export async function clearLocalCache() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const mine = keys.filter((k) => k.startsWith('poslo-dash-cache:'));
    if (mine.length) await AsyncStorage.multiRemove(mine);
  } catch {}
}
