import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

type Row = { id: string; title: string; subtitle?: string; image?: string };

/** The car screen in points. `textScale` is 1 at the standard text size; the limits are CarPlay's for one heading and one list. */
export type CarScreen = { width: number; height: number; textScale: number; maxCards: number; maxRows: number; maxSections: number; source: string };

type CarPlaySearchNative = {
  /** iOS 27 or later: audio apps may show the keyboard search in CarPlay. */
  supported: boolean;
  /** On connect: starts watching the car's keyboard limit. */
  prepare(): Promise<void>;
  /** null when CarPlay is not connected or does not tell. */
  screenSize(): Promise<CarScreen | null>;
  /** Shows or hides CarPlay's mini player on the screens other than Now Playing. False before iOS 27, which always shows it. */
  setMiniPlayer(shown: boolean): Promise<boolean>;
  /** Plate colour (`#rrggbb`) of the symbol tiles in lists and cards, changed in place on the screen shown and on the others when they appear. null: grey. */
  setTileColor(color: string | null): Promise<void>;
  /** Which tab is the open one, also while another screen covers it; -1 when unknown. */
  selectedTab(): Promise<number>;
  /** Puts a button that sends `onButton` above the rows of a tab. `ok`, `no tabs` (not built yet), or why it was refused. */
  addButton(title: string, tab: number): Promise<string>;
  /** Shows the search keyboard. `opened`, `keyboardOff` (the car hides keyboards while driving), or why it was refused. */
  open(): Promise<string>;
  /** Rows for the query `id`; a row with an empty id is only a message. */
  resolve(id: string, rows: Row[]): Promise<void>;
  finishSelect(id: string): Promise<void>;
  addListener(event: 'onQuery', listener: (e: { id: string; text: string }) => void): EventSubscription;
  addListener(event: 'onSelect', listener: (e: { id: string; row: string }) => void): EventSubscription;
  addListener(event: 'onButton', listener: () => void): EventSubscription;
  addListener(event: 'onSubmit', listener: (e: { text: string }) => void): EventSubscription;
  /** The car screen or the text size may have changed: ask for `screenSize` again. */
  addListener(event: 'onScreen', listener: () => void): EventSubscription;
  /** CarPlay refused the search screen after `open()` had answered. */
  addListener(event: 'onRefused', listener: (e: { reason: string }) => void): EventSubscription;
};

/** iOS only (Swift); absent on Android and in tests. */
export const carPlaySearch = requireOptionalNativeModule<CarPlaySearchNative>('CarPlaySearch');
