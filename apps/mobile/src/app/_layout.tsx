import React from 'react';
import {Stack} from 'expo-router';
import {StatusBar} from 'expo-status-bar';
import {useFonts, BebasNeue_400Regular} from '@expo-google-fonts/bebas-neue';
import {Kalam_700Bold} from '@expo-google-fonts/kalam';

import {LoyaltyProvider} from '../context/LoyaltyContext';
import {STACK_OPTIONS} from '../navigation';

export default function RootLayout() {
  const [fontsLoaded] = useFonts({BebasNeue_400Regular, Kalam_700Bold});
  if (!fontsLoaded) {
    return null;
  }
  return (
    <LoyaltyProvider>
      <StatusBar style="light" />
      <Stack screenOptions={STACK_OPTIONS}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="scan" options={{presentation: 'fullScreenModal'}} />
        <Stack.Screen name="reward" options={{presentation: 'fullScreenModal'}} />
      </Stack>
    </LoyaltyProvider>
  );
}
