import React, {useState} from 'react';
import {
  Animated,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {router} from 'expo-router';
import {formatCustomerCode} from '@loyalty/shared';

import {BrandDialog} from '../../components/BrandDialog';
import {Fit} from '../../components/Fit';
import {SafeScreen} from '../../components/SafeScreen';
import {StampCard} from '../../components/StampCard';
import {TILL_CODE, useLoyalty} from '../../context/LoyaltyContext';
import {FOOTER_TEXT, PLACE} from '../../data/mock';
import {useFit} from '../../hooks/useFit';
import {useRedeemStamp} from '../../hooks/useRedeemStamp';
import {colors} from '../../theme';
import {brandImage} from '../../utils/brandImage';
import {FOOTER, LOGO_MIN, LOGO_PAD, SCREEN_PAD, homeLayout} from '../../utils/layout';

/** the app's own - until the business's are downloaded from the server */
const logo = require('../../../assets/brand/logo.jpeg');
const stamp = require('../../../assets/brand/stamp.png');

function openPlace() {
  // the short link first; if it can't be opened, the same place by its coordinates
  Linking.openURL(PLACE.mapsUrl).catch(() =>
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${PLACE.lat},${PLACE.lng}`),
  );
}

/**
 * One screen, no scroll: the stamps on top (sized to the screen's height), the logo in the space left (a tap
 * opens the scanner), the place at the bottom.
 */
export default function CardScreen() {
  const {width, fontScale} = useWindowDimensions();
  /** drawn as on the design, scaled down on a lower phone */
  const fit = useFit();
  const {brandImages, state, refresh, progress, program, promoTitle, redeem} = useLoyalty();
  const blocked = state.customer.blocked === true;
  const [refreshing, setRefreshing] = useState(false);
  /** the card is full: the logo offers the reward - the scanner does not open */
  const [offer, setOffer] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };
  const {slot, gap} = homeLayout({
    width: fit.width,
    height: fit.height,
    fontScale,
    insetTop: 0,
    insetBottom: 0,
    footer: [FOOTER_TEXT.place, FOOTER_TEXT.terms],
  });
  // the cards slide out of the whole screen, not only out of the scaled one
  const {stamping, scale, opacity, cardX} = useRedeemStamp(width / fit.k);
  const stampSide = fit.width - SCREEN_PAD * 2;

  return (
    <SafeScreen style={styles.screen}>
      {/* the screen fits without scrolling; pulled down, it takes the card from the server */}
      <ScrollView
        testID="card-scroll"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.text}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        }>
        <Fit style={styles.canvas}>
          <Animated.View style={{transform: [{translateX: cardX}]}}>
            <StampCard slot={slot} gap={gap} showFull={stamping} />
            {stamping && (
              // the big stamp over the whole card, after the reward was taken
              <View style={styles.stampBox} pointerEvents="none">
                <Animated.Image
                  testID="redeem-stamp"
                  source={brandImage(brandImages.stamp, stamp)}
                  resizeMode="contain"
                  accessibilityLabel="Pieczęć Troll Kebab"
                  style={{
                    width: stampSide,
                    height: stampSide,
                    opacity,
                    transform: [{scale}, {rotate: '-12deg'}],
                  }}
                />
              </View>
            )}
          </Animated.View>

          <View testID="logo-area" style={styles.logoArea}>
            {/* a blocked card: no scans - the button greyed out */}
            <Pressable
              testID="logo-button"
              style={({pressed}) => [styles.logoBox, pressed && styles.pressed, blocked && styles.disabled]}
              onPress={() => (progress.full ? setOffer(true) : router.push('/scan'))}
              disabled={blocked}
              accessibilityRole="button"
              accessibilityState={{disabled: blocked}}
              accessibilityHint="Otwiera skaner kodu przy kasie">
              <Image source={brandImage(brandImages.logo, logo)} style={styles.logo} resizeMode="contain" accessibilityLabel="Troll Kebab" />
            </Pressable>
            {/* the customer's number - the staff finds them by it in the panel; upright along the left edge */}
            {state.customer.id !== '' && (
              <View testID="customer-number" style={styles.numberStrip} pointerEvents="none">
                <Text style={styles.numberText} numberOfLines={1}>
                  Nr klienta: {formatCustomerCode(state.customer.id)}
                </Text>
              </View>
            )}
          </View>

          <Pressable
            style={({pressed}) => [styles.place, pressed && styles.pressed]}
            onPress={openPlace}
            accessibilityRole="link">
            <Text style={styles.placeText}>{FOOTER_TEXT.place}</Text>
          </Pressable>
          <Text style={styles.placeText}>{FOOTER_TEXT.terms}</Text>
        </Fit>
      </ScrollView>

      {offer && (
        <BrandDialog
          title="Masz pełną kartę!"
          message={`Wykorzystaj pieczątki i odbierz\n\n${promoTitle}\n\nPokaż następny ekran przy kasie.`}
          messageAlign="center"
          action={{
            title: 'Wykorzystaj',
            onPress: async () => {
              setOffer(false);
              await redeem(TILL_CODE);
              router.push('/reward');
            },
          }}
          onClose={() => setOffer(false)}
        />
      )}
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
  },
  // the margin around the screen, scaled with it; the customer number stands in the side margin
  canvas: {
    padding: SCREEN_PAD,
  },
  stampBox: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoArea: {
    flex: 1,
    minHeight: LOGO_MIN + LOGO_PAD * 2,
  },
  logoBox: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: LOGO_PAD,
  },
  // in the screen's side margin (SCREEN_PAD), beside the logo - a few points off the edge, where it can be read;
  // the card does not move for it
  numberStrip: {
    position: 'absolute',
    left: -SCREEN_PAD + 6,
    width: SCREEN_PAD,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // wider than the strip, turned upright: it reads from the bottom up
  numberText: {
    width: 200,
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.5,
    textAlign: 'center',
    transform: [{rotate: '-90deg'}],
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.3,
  },
  // as big as the space left allows, 200 at most
  logo: {
    flex: 1,
    aspectRatio: 1,
    maxHeight: 200,
    alignSelf: 'center',
  },
  place: {
    paddingVertical: FOOTER.padding,
  },
  placeText: {
    color: colors.textMuted,
    fontSize: FOOTER.fontSize,
    lineHeight: FOOTER.lineHeight,
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
});
