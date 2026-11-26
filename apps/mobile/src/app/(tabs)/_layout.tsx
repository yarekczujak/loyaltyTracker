import React from 'react';
import {Tabs} from 'expo-router';

import {TAB_OPTIONS} from '../../navigation';

/**
 * The card and the screens next to it (promotions, messages, profile) - with no bar and no header: the app is the
 * card, the logo opens the scanner. Each screen must be declared, or the navigator shows nothing.
 */
export default function TabsLayout() {
  return (
    <Tabs tabBar={() => null} screenOptions={TAB_OPTIONS}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="promos" />
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
