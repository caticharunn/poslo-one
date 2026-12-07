import { View } from 'react-native';
import { AppHeader } from '../src/chrome';
import { T, V } from '../src/ui';

// Panel za vlasnike firmi: prenosi se iz app/dashboard (sljedeći korak).
export default function Panel() {
  return (
    <View style={{ flex: 1, backgroundColor: '#030712' }}>
      <AppHeader back />
      <V cls="flex-1 items-center justify-center p-6">
        <T cls="text-center text-sm text-slate-400">Panel za firme se upravo prenosi u aplikaciju.</T>
      </V>
    </View>
  );
}
