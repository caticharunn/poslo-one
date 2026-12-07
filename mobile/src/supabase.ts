import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

// Ista baza kao poslo.one. Ovo su javni podaci (URL i anon ključ su već u web stranici);
// pristup podacima štite pravila u bazi i API na serveru.
const SUPABASE_URL = 'https://qpptpbjksrqfqjunggrq.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwcHRwYmprc3JxZnFqdW5nZ3JxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUwMDc3MTAsImV4cCI6MjEwMDU4MzcxMH0.jyS2I06CpPj_5mDTROLPOFFF34NFA9yQCJ1skV9cj5g';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // PKCE: Google prijava vrati ?code=..., koji aplikacija zamijeni za sesiju.
    flowType: 'pkce',
  },
});

// Sesija se osvježava samo dok je aplikacija otvorena.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
