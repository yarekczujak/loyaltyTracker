import type {ComponentType, ReactElement} from 'react';
import type {ViewProps} from 'react-native';
import RNCMaskedView from '@react-native-masked-view/masked-view';

/**
 * @react-native-masked-view/masked-view, typed. Its own declaration builds the class from an intersection of
 * constructors, which today's TypeScript reads as a non-component - the component itself is fine.
 */
export const MaskedView = RNCMaskedView as unknown as ComponentType<
  ViewProps & {maskElement: ReactElement; androidRenderingMode?: 'software' | 'hardware'}
>;
