/** Siri is iOS-only. Inert stand-in so shared code can import the module on Android. */
const noop = { remove() {} };
export type SiriResultCodeName = 'success' | 'failure' | 'failureNoMatch' | 'failureOffline' | 'failureUnsupported';
export default {
  entitled: false,
  ready() {},
  setVocabulary(_playlists: string[], _artists: string[]) {},
  complete(_id: string, _code: SiriResultCodeName) {},
  answer(_id: string, _json: string | null) {},
  donatePlay(_id: string, _title: string, _artist: string) {},
  setLibrarySize(_count: number) {},
  inject(_payload: string) {},
  addListener(_event: 'onIntent' | 'onRequest', _listener: (e: { id: string; kind: string; payload: string }) => void) {
    return noop;
  },
};
