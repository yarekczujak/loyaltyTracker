import React from 'react';
import {Alert, ScrollView, StyleSheet, Switch, Text, View} from 'react-native';
import {formatCustomerCode} from '@loyalty/shared';

import {BrandButton} from '../../components/BrandButton';
import {SafeScreen} from '../../components/SafeScreen';
import {useLoyalty} from '../../context/LoyaltyContext';
import {colors, fonts} from '../../theme';
import {formatDate, formatDateTime} from '../../utils/format';

const EVENT_LABEL = {stamp: 'Pieczątka', redeem: 'Odebrany lawasz', void: 'Anulowana pieczątka'} as const;

export default function ProfileScreen() {
  const {state, progress, setMarketingConsent, reset} = useLoyalty();
  const history = [...state.events].reverse().slice(0, 30);

  const confirmReset = () =>
    Alert.alert('Wyczyścić dane demo?', 'Karta, historia i wiadomości zaczną się od nowa.', [
      {text: 'Anuluj', style: 'cancel'},
      {text: 'Wyczyść', style: 'destructive', onPress: reset},
    ]);

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.box}>
          <Text style={styles.label}>TWÓJ NUMER KLIENTA</Text>
          <Text style={styles.code}>{formatCustomerCode(state.customer.id)}</Text>
          <Text style={styles.muted}>Z nami od {formatDate(state.customer.joinedAt)}</Text>
        </View>

        <View style={styles.stats}>
          <View style={[styles.box, styles.stat]}>
            <Text style={styles.statValue}>{progress.totalStamps}</Text>
            <Text style={styles.muted}>pieczątek łącznie</Text>
          </View>
          <View style={[styles.box, styles.stat]}>
            <Text style={styles.statValue}>{progress.totalRedeems}</Text>
            <Text style={styles.muted}>darmowych lawaszy</Text>
          </View>
        </View>

        <View style={[styles.box, styles.consent]}>
          <View style={styles.consentText}>
            <Text style={styles.consentTitle}>Promocje i powiadomienia</Text>
            <Text style={styles.muted}>Troll Kebab może wysyłać mi oferty.</Text>
          </View>
          <Switch
            value={state.customer.marketingConsent}
            onValueChange={setMarketingConsent}
            trackColor={{true: colors.reward, false: colors.surface}}
            thumbColor={colors.text}
          />
        </View>

        <Text style={styles.section}>HISTORIA</Text>
        {history.length === 0 ? (
          <Text style={styles.muted}>Pierwsza pieczątka czeka przy kasie.</Text>
        ) : (
          history.map(e => (
            <View key={e.id} style={styles.event}>
              <Text style={[styles.eventLabel, e.type === 'redeem' && {color: colors.reward}]}>
                {EVENT_LABEL[e.type]}
              </Text>
              <Text style={styles.muted}>{formatDateTime(e.createdAt)}</Text>
            </View>
          ))
        )}

        {__DEV__ && (
          <BrandButton title="Wyczyść dane demo" variant="outline" onPress={confirmReset} style={styles.reset} />
        )}
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  box: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  label: {
    fontFamily: fonts.display,
    fontSize: 14,
    letterSpacing: 1.5,
    color: colors.textMuted,
  },
  code: {
    fontFamily: fonts.display,
    fontSize: 44,
    letterSpacing: 4,
    color: colors.text,
  },
  muted: {
    color: colors.textMuted,
  },
  stats: {
    flexDirection: 'row',
    gap: 12,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: fonts.display,
    fontSize: 40,
    color: colors.accent,
  },
  consent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  consentText: {
    flex: 1,
  },
  consentTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  section: {
    fontFamily: fonts.display,
    fontSize: 18,
    letterSpacing: 1.5,
    color: colors.textMuted,
    marginTop: 12,
  },
  event: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(234,217,172,0.2)',
  },
  eventLabel: {
    color: colors.text,
    fontSize: 15,
  },
  reset: {
    marginTop: 24,
  },
});
