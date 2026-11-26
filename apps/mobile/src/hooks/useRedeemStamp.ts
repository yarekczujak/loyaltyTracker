import {useEffect, useRef, useState} from 'react';
import {Animated, Easing} from 'react-native';
import * as Haptics from 'expo-haptics';
import {useIsFocused} from 'expo-router';

import {useLoyalty} from '../context/LoyaltyContext';

/** how the big stamp lands and how the cards change places, in ms */
export const STAMP_TIMING = {fall: 320, shake: 60, hold: 1000, slide: 320};

/**
 * After the reward was taken, back on the card: the big stamp falls onto the card that was full, the card shakes,
 * then it slides out to the left and the clean card slides in from the right.
 * While the reward screen still covers the card, the stamp waits there, invisible; it falls once the card is seen.
 * `width`: how far the cards slide.
 */
export function useRedeemStamp(width: number) {
  const {pendingStamp, clearPendingStamp} = useLoyalty();
  const focused = useIsFocused();
  // created once, kept between renders
  const [scale] = useState(() => new Animated.Value(3));
  const [opacity] = useState(() => new Animated.Value(0));
  const [cardX] = useState(() => new Animated.Value(0));
  const running = useRef(false);
  /** the full card is out; the clean one slides in once it is rendered */
  const awaitingSlideIn = useRef(false);

  useEffect(() => {
    if (!focused || !pendingStamp || running.current) {
      return;
    }
    running.current = true;
    scale.setValue(3);
    opacity.setValue(0);
    cardX.setValue(0);

    const t = STAMP_TIMING;
    Animated.parallel([
      Animated.timing(scale, {toValue: 1, duration: t.fall, easing: Easing.in(Easing.cubic), useNativeDriver: true}),
      Animated.timing(opacity, {toValue: 1, duration: t.fall / 2, useNativeDriver: true}),
    ]).start(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      Animated.sequence([
        // the thump
        Animated.timing(cardX, {toValue: 6, duration: t.shake, useNativeDriver: true}),
        Animated.timing(cardX, {toValue: -4, duration: t.shake, useNativeDriver: true}),
        Animated.timing(cardX, {toValue: 0, duration: t.shake, useNativeDriver: true}),
        Animated.delay(t.hold),
        // the full card goes out to the left
        Animated.timing(cardX, {toValue: -width, duration: t.slide, easing: Easing.in(Easing.quad), useNativeDriver: true}),
      ]).start(() => {
        // off the screen on the right, the card turns clean; it slides in only once React has rendered it clean
        // (the effect below) - started here, the native animation would run ahead of the render and bring the
        // full card back for a few frames
        cardX.setValue(width);
        awaitingSlideIn.current = true;
        running.current = false;
        clearPendingStamp();
      });
    });
  }, [focused, pendingStamp, width, scale, opacity, cardX, clearPendingStamp]);

  // the clean card is rendered (pendingStamp went false and React committed it): now it comes in from the right
  useEffect(() => {
    if (pendingStamp || !awaitingSlideIn.current) {
      return;
    }
    awaitingSlideIn.current = false;
    Animated.timing(cardX, {
      toValue: 0,
      duration: STAMP_TIMING.slide,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [pendingStamp, cardX]);

  return {stamping: pendingStamp, scale, opacity, cardX};
}
