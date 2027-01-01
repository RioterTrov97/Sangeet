import { Pressable, Text, TextInput, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Icon } from './Icon';

/** Rounded search box that filters what is already on the page. */
export function SearchField({ value, onChange, placeholder, autoFocus }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean }) {
  const { theme } = useUnistyles();
  return (
    <View style={styles.wrap}>
      <Icon name="magnifyingglass" size={18} tintColor={theme.colors.textSecondary} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        autoFocus={autoFocus}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textSecondary}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={placeholder}
      />
      {value ? (
        <Pressable hitSlop={10} onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Clear search">
          <Icon name="xmark.circle.fill" size={18} tintColor={theme.colors.textTertiary} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A `SearchField` with Cancel: takes the place of a header's chips while searching the page. */
export function SearchBar({ onCancel, ...field }: { value: string; onChange: (v: string) => void; placeholder: string; onCancel: () => void }) {
  return (
    <View style={styles.bar}>
      <SearchField {...field} autoFocus />
      <Pressable hitSlop={8} onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel search">
        <Text style={styles.cancel}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  wrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg, height: 48, borderRadius: theme.radii.full, backgroundColor: '#363636', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg },
  cancel: { color: theme.colors.text, ...theme.typography.body },
  input: { flex: 1, color: theme.colors.text, ...theme.typography.bodyLarge },
}));
