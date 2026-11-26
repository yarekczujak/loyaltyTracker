import React from 'react';
import {Image, StyleSheet, View} from 'react-native';

import {useLoyalty} from '../context/LoyaltyContext';
import {colors} from '../theme';
import {brandImage} from '../utils/brandImage';
import {stampPose} from '../utils/stampPose';

/** the card's stamp: the monochrome troll as ink, with grain and drips (tools/make-card-stamp.mjs) */
const stamp = require('../../assets/brand/stamp-small.png');

type Props = {
  size: number;
  filled: boolean;
  /** the 10th slot, the reward: green, its stamp turned round by 1-4 quarter turns */
  reward: boolean;
  /** fixes how this stamp lies in its circle (see stampPose) */
  seed: string;
};

/**
 * A place for a stamp: an orange circle (the 10th, the reward: green). Stamped: the troll inked on it, big, tilted
 * and a bit off the centre like one pressed by hand - what misses the circle is cut off.
 */
export function StampSlot({size, filled, reward, seed}: Props) {
  const {brandImages} = useLoyalty();
  const ring = {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: reward ? colors.reward : colors.accent,
  };

  if (!filled) {
    return <View testID="stamp-slot" accessibilityState={{selected: false}} style={[styles.circle, ring]} />;
  }

  const pose = stampPose(seed);
  // a bit larger than the circle: the circle cuts it, like ink that missed the paper
  const side = size * 1.15;
  // the reward stamp: turned round by 1-4 quarter turns, then the hand's tilt
  const rotate = pose.rotate + (reward ? pose.quarterTurns * 90 : 0);
  return (
    <View testID="stamp-slot" accessibilityState={{selected: true}} style={[styles.circle, ring, styles.cut]}>
      <Image
        testID="slot-stamp"
        source={brandImage(brandImages['stamp-small'], stamp)}
        resizeMode="contain"
        style={{
          width: side,
          height: side,
          transform: [
            {translateX: pose.dx * size},
            {translateY: pose.dy * size},
            {rotate: `${rotate}deg`},
            {skewX: `${pose.skewX}deg`},
            {skewY: `${pose.skewY}deg`},
          ],
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // the ink that misses the circle is not on the card
  cut: {
    overflow: 'hidden',
  },
});
