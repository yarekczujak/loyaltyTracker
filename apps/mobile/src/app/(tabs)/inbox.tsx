import React from 'react';
import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';

import {SafeScreen} from '../../components/SafeScreen';
import {useLoyalty} from '../../context/LoyaltyContext';
import {colors, fonts} from '../../theme';
import {formatDateTime} from '../../utils/format';

/** the pushes the business sent - the same messages land here, so a missed notification is not lost */
export default function InboxScreen() {
  const {state, markRead} = useLoyalty();
  return (
    <SafeScreen>
      <FlatList
        data={state.messages}
        keyExtractor={m => m.id}
        contentContainerStyle={styles.content}
        ListEmptyComponent={<Text style={styles.empty}>Brak wiadomości.</Text>}
        renderItem={({item}) => (
          <Pressable style={[styles.row, !item.read && styles.unread]} onPress={() => !item.read && markRead(item.id)}>
            {!item.read && <View style={styles.dot} />}
            <View style={styles.text}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
              <Text style={styles.date}>{formatDateTime(item.sentAt)}</Text>
            </View>
          </Pressable>
        )}
      />
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 10,
  },
  empty: {
    fontFamily: fonts.hand,
    fontSize: 18,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 48,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  unread: {
    borderWidth: 1,
    borderColor: colors.accent,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 8,
    backgroundColor: colors.accent,
  },
  text: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.text,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
    opacity: 0.85,
  },
  date: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 6,
  },
});
