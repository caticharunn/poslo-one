import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Koliko su stvari koje lebde podignute od dna: iPhone prati crtu za povlačenje, Android stoji iznad svojih dugmadi. */
export function useLift() {
  const { bottom } = useSafeAreaInsets();
  return Platform.OS === 'ios' ? Math.max(12, bottom - 8) : bottom + 10;
}

/** Gornja dugmad u panelu (nacrt 1B): visina i razmak od statusne trake. */
export const HEAD = { height: 48, gap: 6 };
/** Prostor koji gornja dugmad zauzimaju od vrha ekrana. Ekrani ga dodaju na početak, da ništa ne počne ispod njih. */
export function useTopSpace() {
  return useSafeAreaInsets().top + HEAD.gap + HEAD.height;
}
