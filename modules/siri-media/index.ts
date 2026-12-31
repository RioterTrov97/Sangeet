import { requireNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

export type SiriResultCodeName = 'success' | 'failure' | 'failureNoMatch' | 'failureOffline' | 'failureUnsupported';

type SiriMediaNative = {
  /** This build has the Siri entitlement (paid team). */
  entitled: boolean;
  /** JS listener is registered: flush intents queued natively while JS was booting. */
  ready(): void;
  /** Donates playlist titles and artist names to Siri (INVocabulary). */
  setVocabulary(playlists: string[], artists: string[]): void;
  /** Reports the outcome of an intent so Siri can speak about it. */
  complete(id: string, code: SiriResultCodeName): void;
  /** Answers an `onRequest` with JSON, or null when it failed. */
  answer(id: string, json: string | null): void;
  /** Tells Siri which song was played here, so it learns to pick Sangeet. No-op without the Siri entitlement. */
  donatePlay(id: string, title: string, artist: string): void;
  /** Roughly how much music the user keeps here (INMediaUserContext), another signal for Siri. */
  setLibrarySize(count: number): void;
  /** Dev driver: injects an intent through the same native -> JS path (JSON of SiriIntentInput). */
  inject(payload: string): void;
  addListener(event: 'onIntent', listener: (e: { id: string; payload: string }) => void): EventSubscription;
  /** iOS 27 App Intents: `search` (Siri looks for songs) and `play` (Siri plays one of them). */
  addListener(event: 'onRequest', listener: (e: { id: string; kind: string; payload: string }) => void): EventSubscription;
};

export default requireNativeModule<SiriMediaNative>('SiriMedia');
