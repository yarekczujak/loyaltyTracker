import {useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {fitScreen} from '../utils/layout';

/** this phone's room between the system bars, fitted to the design (fitScreen) */
export function useFit() {
  const {width, height} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return fitScreen({width: width - insets.left - insets.right, height: height - insets.top - insets.bottom});
}
