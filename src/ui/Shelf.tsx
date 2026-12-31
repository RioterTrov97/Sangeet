import { FlashList } from '@shopify/flash-list';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { playSong } from './playSong';
import type { MusicItem } from '../youtube/models';
import { itemSheet } from './actions';
import { CARD, SectionTitle, Card } from './Layout';
import { openItem } from './nav';
import { itemSubtitle, itemTitle } from './itemText';

type TitleProps = { /** None: the row continues what is above it. */ title?: string; /** Optional link on the title row (e.g. See all). */ action?: string; onAction?: () => void };

/** Title + a horizontal row of any cards. Hidden when there are none. */
export function CardRow<T>({ items, keyOf, render, title, ...link }: TitleProps & { items: T[]; keyOf: (it: T) => string; render: (it: T) => ReactElement }) {
  if (!items.length) return null;
  return (
    <View style={!title && styles.under}>
      {title ? <SectionTitle title={title} {...link} /> : null}
      <FlashList
        horizontal
        data={items}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={Gap}
        keyExtractor={(it, i) => `${keyOf(it)}-${i}`}
        renderItem={({ item }) => render(item)}
      />
    </View>
  );
}

/** A `CardRow` of music items. Tracks play (and start radio); other kinds open their page. Artists are smaller circles. */
export function Shelf({ items, source = 'shelf', wide, large, ...title }: TitleProps & { items: MusicItem[]; source?: string; /** 16:9 cards (videos). */ wide?: boolean; large?: boolean }) {
  const artists = items.every((i) => i.kind === 'artist');
  const size = wide ? CARD.video : artists ? CARD.artist : large ? CARD.large : CARD.cover;
  return (
    <CardRow
      {...title}
      items={items}
      keyOf={(it) => `${it.kind}-${it.id}`}
      render={(item) => (
        <Card
          art={item.artwork}
          size={size}
          round={item.kind === 'artist'}
          wide={wide}
          title={itemTitle(item)}
          subtitle={artists && item.kind === 'artist' ? item.subtitle : itemSubtitle(item)} // a row of only artists needs no "Artist" under each
          onLongPress={() => itemSheet(item)}
          onPress={() => (item.kind === 'track' ? playSong([item], 0, { source }) : openItem(item))}
        />
      )}
    />
  );
}

const Gap = () => <View style={styles.gap} />;

const styles = StyleSheet.create((theme) => ({
  content: { paddingHorizontal: theme.spacing.lg },
  gap: { width: theme.spacing.lg },
  under: { marginTop: theme.spacing.lg },
}));
