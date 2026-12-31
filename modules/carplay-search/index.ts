import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

type Row = { id: string; title: string; subtitle?: string; image?: string };

type CarPlaySearchNative = {
  /** iOS 27 or later: audio apps may show the keyboard search in CarPlay. */
  supported: boolean;
  /** On connect: starts watching the car's keyboard limit. */
  prepare(): Promise<void>;
  /** Shows the search keyboard. `opened`, `keyboardOff` (the car hides keyboards while driving), or why it was refused. */
  open(): Promise<string>;
  /** Rows for the query `id`; a row with an empty id is only a message. */
  resolve(id: string, rows: Row[]): Promise<void>;
  finishSelect(id: string): Promise<void>;
  addListener(event: 'onQuery', listener: (e: { id: string; text: string }) => void): EventSubscription;
  addListener(event: 'onSelect', listener: (e: { id: string; row: string }) => void): EventSubscription;
  addListener(event: 'onSubmit', listener: (e: { text: string }) => void): EventSubscription;
  /** CarPlay refused the search screen after `open()` had answered. */
  addListener(event: 'onRefused', listener: (e: { reason: string }) => void): EventSubscription;
};

/** iOS only (Swift); absent on Android and in tests. */
export const carPlaySearch = requireOptionalNativeModule<CarPlaySearchNative>('CarPlaySearch');
