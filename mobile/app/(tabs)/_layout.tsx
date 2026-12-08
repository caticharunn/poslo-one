import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { AppHeader, MoreSheet, TabBar } from '../../src/chrome';
import { useC } from '../../src/ui';

// Isto kao u aplikaciji na webu: zaglavlje gore, četiri taba dolje, meni "Više" odozdo.
// Prelaz između tabova: ekran lagano klizne i pojavi se (kao na iPhoneu), a svi tabovi se učitaju odmah.
export default function TabsLayout() {
  const col = useC();
  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader />
      <View style={{ flex: 1 }}>
        <Tabs
          tabBar={(props) => <TabBar {...(props as any)} />}
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: col('#030712') }, animation: 'shift', lazy: false }}
        >
          <Tabs.Screen name="index" />
          <Tabs.Screen name="termini" />
          <Tabs.Screen name="profil" />
        </Tabs>
        <MoreSheet />
      </View>
    </View>
  );
}
