import React from 'react';
import {View, type ViewProps} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

type Props = ViewProps & {
  /** more space above and below, on top of the system bars */
  pad?: number;
};

/** a screen's content kept off the status bar and the navigation bar - no text may go under them */
export function SafeScreen({pad = 0, style, children, ...rest}: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View
      testID="safe-area"
      {...rest}
      style={[
        {flex: 1},
        style,
        {
          paddingTop: insets.top + pad,
          paddingBottom: insets.bottom + pad,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}>
      {children}
    </View>
  );
}
