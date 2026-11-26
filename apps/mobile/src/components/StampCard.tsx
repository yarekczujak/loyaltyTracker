import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {useLoyalty} from '../context/LoyaltyContext';
import {colors, fonts} from '../theme';
import {PER_ROW, STATUS, TITLE} from '../utils/layout';
import {stampsWord} from '../utils/format';
import {StampSlot} from './StampSlot';

/**
 * 5 rows of 2; `slot` and `gap` come from homeLayout, so the card fits the screen. `showFull`: the card as it was
 * just before the reward was taken - full, whatever the ledger says now.
 */
export function StampCard({slot, gap, showFull = false}: {slot: number; gap: number; showFull?: boolean}) {
  const {program, progress: real, state} = useLoyalty();
  const progress = showFull ? {...real, filled: program.stampsRequired, full: true} : real;

  const status = state.customer.blocked
    ? 'Karta zablokowana – zapytaj obsługę lokalu.'
    : progress.full
    ? `Karta pełna! Zeskanuj kod przy kasie i odbierz ${program.rewardName}.`
    : `Zbierz ${program.stampsRequired} ${stampsWord(program.stampsRequired)} i odbierz ${program.rewardName} gratis`;

  const rows = Array.from({length: Math.ceil(program.stampsRequired / PER_ROW)}, (_, r) =>
    Array.from({length: PER_ROW}, (__, c) => r * PER_ROW + c).filter(i => i < program.stampsRequired),
  );

  return (
    <View style={styles.outer}>
      <View style={styles.inner}>
        <Text style={styles.title}>KARTA STAŁEGO TROLLA</Text>

        <View testID="stamp-grid" style={{gap}}>
          {rows.map((row, r) => (
            <View key={r} testID="stamp-row" style={[styles.row, {gap}]}>
              {row.map(i => (
                <StampSlot
                  key={i}
                  // this card's i-th stamp: the same pose as long as it is on the card
                  seed={`${state.customer.id}:${real.totalRedeems}:${i}`}
                  size={slot}
                  filled={i < progress.filled}
                  reward={i === program.stampsRequired - 1}
                />
              ))}
            </View>
          ))}
        </View>

        <Text
          style={[styles.status, progress.full && styles.statusFull, state.customer.blocked && styles.statusBlocked]}>
          {status}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // two frames, like the logo's ring
  outer: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 520,
    padding: 6,
    borderWidth: 2,
    borderColor: colors.text,
    borderRadius: 26,
    backgroundColor: colors.background,
  },
  inner: {
    alignItems: 'center',
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(234,217,172,0.35)',
    borderRadius: 20,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: TITLE.fontSize,
    lineHeight: TITLE.lineHeight,
    letterSpacing: 2,
    color: colors.text,
    marginBottom: TITLE.marginBottom,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  status: {
    fontFamily: fonts.hand,
    fontSize: STATUS.fontSize,
    lineHeight: STATUS.lineHeight,
    color: colors.text,
    textAlign: 'center',
    marginTop: STATUS.marginTop,
  },
  statusBlocked: {
    color: colors.danger,
  },
  statusFull: {
    color: colors.reward,
  },
});
