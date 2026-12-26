import { Alert, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { sarajevoInstant } from './when';

// "U kalendar": otvori kalendar telefona s popunjenim terminom, a korisnik sam sačuva.
// Aplikacija ne čita kalendar. Dugme se vidi samo u verziji aplikacije koja ima ovaj dodatak.
export const hasCalendar = Platform.OS !== 'web' && !!requireOptionalNativeModule('ExpoCalendar');

export async function addToCalendar(input: { title: string; start: string; end?: string; minutes?: number | null; place?: string; error: string }) {
  if (!hasCalendar) return;
  const startDate = sarajevoInstant(input.start);
  if (!startDate) return;
  const endDate = (input.end && sarajevoInstant(input.end)) || new Date(startDate.getTime() + (Number(input.minutes) > 0 ? Number(input.minutes) : 60) * 60000);
  try {
    // Učita se tek ovdje, da starija verzija bez dodatka nikad ne dođe do njega.
    const Calendar = require('expo-calendar/legacy') as typeof import('expo-calendar/legacy');
    // Od iOS 17 i na Androidu upis ide kroz prozor samog telefona, bez dozvole. Stariji iPhone traži dozvolu.
    if (Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) < 17) {
      const p = await Calendar.requestCalendarPermissionsAsync();
      if (!p.granted) return;
    }
    await Calendar.createEventInCalendarAsync({ title: input.title, startDate, endDate, timeZone: 'Europe/Sarajevo', location: input.place || undefined });
  } catch {
    Alert.alert(input.error);
  }
}
