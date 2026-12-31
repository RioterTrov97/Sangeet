import { create } from 'zustand';

import { getJson, setJson } from '../util/storage';

export const MIX_SIZES = [25, 50, 100] as const;
export type MixSettings = {
  /** Count what is played on this phone. */
  learn: boolean;
  /** Songs in each list. */
  size: number;
  /** Ids of the mixes kept downloaded. */
  offline: string[];
};

const KEY = 'mixes.settings.v1';
const DEFAULTS: MixSettings = { learn: true, size: 50, offline: [] };

export const useMixSettings = create<MixSettings>(() => ({ ...DEFAULTS, ...(getJson<Partial<MixSettings>>(KEY) ?? {}) }));
export const mixSettings = () => useMixSettings.getState();
export function setMixSettings(patch: Partial<MixSettings>): void {
  useMixSettings.setState(patch);
  const { learn, size, offline } = mixSettings();
  setJson(KEY, { learn, size, offline });
}
