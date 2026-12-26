import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { AppHeader, MoreSheet, TabBar } from '../../src/chrome';
import { GlassArea } from '../../src/Glass';
import { useC } from '../../src/ui';

// Zaglavlje gore, meni "Više" odozdo, a donja traka lebdi preko sadržaja (nacrt B, 26.12.2026).
// Prelaz između tabova: ekran lagano klizne i pojavi se (kao na iPhoneu), a svi tabovi se učitaju odmah.
export default function TabsLayout() {
  const col = useC();
  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <GlassArea over={<TabBar />}>
        <AppHeader />
        <View style={{ flex: 1 }}>
        <Tabs
          tabBar={() => null}
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: col('#030712') }, animation: 'shift', lazy: false }}
        >
          <Tabs.Screen name="index" />
          <Tabs.Screen name="termini" />
          <Tabs.Screen name="profil" />
        </Tabs>
        <MoreSheet />
        </View>
      </GlassArea>
    </View>
  );
}
