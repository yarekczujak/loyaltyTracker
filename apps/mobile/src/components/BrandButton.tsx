import React from 'react';
import {Pressable, StyleSheet, Text, type StyleProp, type ViewStyle} from 'react-native';

import {colors, fonts} from '../theme';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'accent' | 'reward' | 'outline';
  style?: StyleProp<ViewStyle>;
};

export function BrandButton({title, onPress, variant = 'accent', style}: Props) {
  const outline = variant === 'outline';
  return (
    <Pressable
      onPress={onPress}
      style={({pressed}) => [
        styles.button,
        outline ? styles.outline : {backgroundColor: variant === 'reward' ? colors.reward : colors.accent},
        pressed && styles.dim,
        style,
      ]}>
      <Text style={[styles.title, outline && styles.outlineTitle]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 56,
    paddingHorizontal: 20,
    borderRadius: 16,
  },
  outline: {
    borderWidth: 2,
    borderColor: colors.text,
  },
  dim: {
    opacity: 0.6,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 24,
    letterSpacing: 1.5,
    color: colors.background,
  },
  outlineTitle: {
    color: colors.text,
  },
});
