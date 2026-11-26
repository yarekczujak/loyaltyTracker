import type {ImageSourcePropType} from 'react-native';

/** the business's image kept on the phone, or the app's own when there is none */
export const brandImage = (uri: string | undefined, own: ImageSourcePropType): ImageSourcePropType =>
  uri ? {uri} : own;
