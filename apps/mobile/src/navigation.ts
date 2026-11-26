import {colors} from './theme';

/** the screens change at once: no slide, no fade, no swipe to go back */
export const STACK_OPTIONS = {
  headerShown: false,
  contentStyle: {backgroundColor: colors.background},
  animation: 'none',
  gestureEnabled: false,
} as const;

/** the tabs hold the screens only: no animation, no header (the tab bar is not rendered at all) */
export const TAB_OPTIONS = {
  animation: 'none',
  headerShown: false,
  sceneStyle: {backgroundColor: colors.background},
} as const;
