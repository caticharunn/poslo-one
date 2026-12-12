import { Alert } from 'react-native';

// Dok neka forma u panelu ima nesačuvane promjene, prelazak na drugu stranicu traži potvrdu.
let dirty = false;
export const setUnsaved = (value: boolean) => { dirty = value; };
export function leaveGuard(go: () => void) {
  if (!dirty) { go(); return; }
  Alert.alert('Niste sačuvali promjene', 'Ako izađete, promjene će se izgubiti.', [
    { text: 'Ostani', style: 'cancel' },
    { text: 'Izađi bez spremanja', style: 'destructive', onPress: () => { dirty = false; go(); } },
  ]);
}
