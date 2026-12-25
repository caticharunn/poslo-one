import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '../src/supabase';
import { useC } from '../src/ui';

// Povratak s Google prijave (posloone:///auth?code=...). Na nekim Android telefonima sistem otvori ovaj link
// kao ekran umjesto da ga preda prijavi; ovdje se prijava završi i korisnik se vrati tamo gdje je bio.
export default function AuthReturn() {
  const col = useC();
  const { code } = useLocalSearchParams<{ code?: string }>();

  useEffect(() => {
    let alive = true;
    (async () => {
      // Prijava u pozadini možda već razmjenjuje isti kod; sačekaj je kratko.
      for (let i = 0; i < 15 && alive; i++) {
        const { data } = await supabase.auth.getSession();
        if (data.session) break;
        if (i === 5 && typeof code === 'string' && code) await supabase.auth.exchangeCodeForSession(code).catch(() => null);
        await new Promise((r) => setTimeout(r, 200));
      }
      if (!alive) return;
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        if (router.canGoBack()) router.back();
        else router.replace('/');
      } else {
        router.replace('/prijava');
      }
    })();
    return () => { alive = false; };
  }, [code]);

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712'), alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color="#93c5fd" />
    </View>
  );
}
