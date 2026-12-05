import React, {type ReactNode} from 'react';
import {View, type StyleProp, type ViewStyle} from 'react-native';

import {useFit} from '../hooks/useFit';

/**
 * A screen's content drawn as on the design, then scaled down to the phone (fitScreen) - the same picture on a
 * lower phone, nothing to scroll. Goes inside SafeScreen, the whole room between the system bars.
 */
export function Fit({children, style}: {children: ReactNode; style?: StyleProp<ViewStyle>}) {
  const {k, width, height} = useFit();
  return (
    <View style={{width: width * k, height: height * k, alignSelf: 'center'}}>
      <View testID="fit-canvas" style={[style, {width, height, transformOrigin: 'top left', transform: [{scale: k}]}]}>
        {children}
      </View>
    </View>
  );
}
