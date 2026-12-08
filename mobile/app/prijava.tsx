import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { AppHeader } from '../src/chrome';
import AuthForm from '../src/AuthForm';
import { useC } from '../src/ui';

// Prijava (otvara se kad akcija traži nalog, npr. potvrda termina), isto kao /nalog na webu.
export default function Prijava() {
  const col = useC();
  return (
    <View style={{ flex: 1, backgroundColor: col('#050a18') }}>
      <AppHeader back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 32, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <AuthForm onDone={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
