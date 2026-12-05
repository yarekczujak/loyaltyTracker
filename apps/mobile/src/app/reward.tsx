import React, {useMemo} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {router} from 'expo-router';
import {formatCustomerCode} from '@loyalty/shared';

import {BrandButton} from '../components/BrandButton';
import {Fit} from '../components/Fit';
import {KebabIcon} from '../components/KebabIcon';
import {SafeScreen} from '../components/SafeScreen';
import {useLoyalty} from '../context/LoyaltyContext';
import {colors, fonts} from '../theme';
import {formatDateTime} from '../utils/format';

/** shown to the cashier right after the reward was taken - the time and the code make a screenshot useless */
export default function RewardScreen() {
  const {state, promoTitle} = useLoyalty();
  const redeemedAt = useMemo(() => {
    const last = [...state.events].reverse().find(e => e.type === 'redeem');
    return last ? formatDateTime(last.createdAt) : '';
  }, [state.events]);

  return (
    <SafeScreen style={styles.screen}>
      {/* on a lower phone: the design, scaled down */}
      <Fit>
        <View style={styles.center}>
          <Text style={styles.small}>POKAŻ TEN EKRAN PRZY KASIE</Text>
          <KebabIcon size={160} />
          <Text style={styles.big}>{`${promoTitle.toUpperCase()} GRATIS`}</Text>
          <Text style={styles.hand}>Siła smaku!</Text>
          <View style={styles.meta}>
            <Text style={styles.metaText}>Odebrano: {redeemedAt}</Text>
            <Text style={styles.metaText}>Klient: {formatCustomerCode(state.customer.id)}</Text>
          </View>
        </View>
        <BrandButton title="Gotowe" variant="outline" onPress={() => router.back()} style={styles.button} />
      </Fit>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.reward,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  small: {
    fontFamily: fonts.display,
    fontSize: 20,
    letterSpacing: 2,
    color: colors.background,
    marginBottom: 16,
  },
  big: {
    fontFamily: fonts.display,
    fontSize: 56,
    color: colors.text,
    textAlign: 'center',
    marginTop: 12,
    textShadowColor: colors.background,
    textShadowOffset: {width: 3, height: 3},
    textShadowRadius: 0,
  },
  hand: {
    fontFamily: fonts.hand,
    fontSize: 26,
    color: colors.background,
  },
  meta: {
    marginTop: 28,
    padding: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(30,21,16,0.85)',
    gap: 4,
  },
  metaText: {
    fontFamily: fonts.display,
    fontSize: 22,
    letterSpacing: 1,
    color: colors.text,
    textAlign: 'center',
  },
  button: {
    margin: 16,
    borderColor: colors.background,
    backgroundColor: colors.background,
  },
});
