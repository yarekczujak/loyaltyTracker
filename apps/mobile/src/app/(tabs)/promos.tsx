import React from 'react';
import {FlatList, StyleSheet, Text, View} from 'react-native';

import {SafeScreen} from '../../components/SafeScreen';
import {useLoyalty} from '../../context/LoyaltyContext';
import {colors, fonts} from '../../theme';
import {formatDate} from '../../utils/format';

export default function PromosScreen() {
  const {promotions} = useLoyalty();
  return (
    <SafeScreen>
      <FlatList
        data={promotions}
        keyExtractor={p => p.id}
        contentContainerStyle={styles.content}
        ListEmptyComponent={<Text style={styles.empty}>Na razie brak promocji. Zajrzyj wkrótce!</Text>}
        renderItem={({item}) => (
          <View style={styles.card}>
            {item.badge && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{item.badge}</Text>
              </View>
            )}
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
            <Text style={styles.valid}>Ważna do {formatDate(item.validTo)}</Text>
          </View>
        )}
      />
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 14,
  },
  empty: {
    fontFamily: fonts.hand,
    fontSize: 18,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 48,
  },
  card: {
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(234,217,172,0.25)',
    backgroundColor: colors.surface,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: colors.accent,
    transform: [{rotate: '-3deg'}],
    marginBottom: 8,
  },
  badgeText: {
    fontFamily: fonts.display,
    fontSize: 16,
    letterSpacing: 1,
    color: colors.background,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.text,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
    opacity: 0.85,
    marginTop: 4,
  },
  valid: {
    fontFamily: fonts.hand,
    fontSize: 15,
    color: colors.textMuted,
    marginTop: 10,
  },
});
