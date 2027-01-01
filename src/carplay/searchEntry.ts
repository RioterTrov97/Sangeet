import { getJson, setJson } from '../util/storage';

const KEY = 'carplay.searchButton';

/** What opens the keyboard in CarPlay's Search tab: a card, or (Diagnostics) a button above the list. Read on each load of the tab. */
export const usesSearchButton = (): boolean => getJson<boolean>(KEY) === true;
export const setUsesSearchButton = (on: boolean): void => setJson(KEY, on);
