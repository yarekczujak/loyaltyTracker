import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {X} from 'lucide-react-native';

import {useFit} from '../hooks/useFit';
import {colors, fonts} from '../theme';
import {BrandButton} from './BrandButton';

type Props = {
  title: string;
  message: string;
  /** the one button; none: the X is the only way out */
  action?: {title: string; onPress: () => void};
  /** the X in the corner */
  onClose: () => void;
  /** 'reward': good news (green), 'warning': something is wrong (the orange of "KEBAB") */
  tone?: 'reward' | 'warning';
  /** the message's alignment; centred unless set */
  messageAlign?: 'center' | 'justify';
};

/** the backdrop's margin around the dialog */
const MARGIN = 24;
const MAX_WIDTH = 420;

/**
 * the app's own dialog, in the card's style - over the screen it is shown on, no animation; on a lower phone the
 * design's dialog, scaled down like the screen (fitScreen)
 */
export function BrandDialog({title, message, action, onClose, tone = 'reward', messageAlign = 'center'}: Props) {
  const fit = useFit();
  return (
    <View style={styles.backdrop}>
      <View
        testID="dialog-box"
        style={[styles.outer, {width: Math.min(fit.width - MARGIN * 2, MAX_WIDTH), transform: [{scale: fit.k}]}]}
        accessibilityViewIsModal>
        <View style={styles.inner}>
          <Text style={[styles.title, {color: tone === 'warning' ? colors.accent : colors.reward}]}>{title}</Text>
          <Text style={[styles.message, {textAlign: messageAlign}]}>{message}</Text>
          {action && (
            <BrandButton title={action.title} variant="reward" onPress={action.onPress} style={styles.action} />
          )}
        </View>
        <Pressable style={styles.close} onPress={onClose} accessibilityLabel="Zamknij okno" hitSlop={12}>
          <X color={colors.text} size={22} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: MARGIN,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  // two frames, like the card
  outer: {
    padding: 6,
    borderWidth: 2,
    borderColor: colors.text,
    borderRadius: 26,
    backgroundColor: colors.background,
  },
  inner: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(234,217,172,0.35)',
    borderRadius: 20,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 34,
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  message: {
    fontFamily: fonts.hand,
    fontSize: 18,
    lineHeight: 26,
    color: colors.text,
    textAlign: 'center',
    marginTop: 8,
  },
  action: {
    alignSelf: 'stretch',
    marginTop: 20,
  },
  close: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
