import type { DownloadGroup } from './manager';

jest.mock('../../modules/stream-proxy', () => ({ __esModule: true, default: {} }));
jest.mock('../util/storage', () => ({ getJson: () => undefined, setJson: () => {} }));
jest.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));
jest.mock('../db/client', () => ({ getDb: () => undefined }));
jest.mock('../player/proxy', () => ({ resolver: {}, toNative: () => ({}) }));

/* eslint-disable @typescript-eslint/no-require-imports -- must load after the mocks above are initialised */
const { collectionStatus } = require('./manager') as typeof import('./manager');

const tracks = [{ id: '1' }, { id: '2' }];
const state = (groups: DownloadGroup[]) =>
  ({ byId: { 1: { state: 'done' }, 2: { state: 'done' } }, groups, rev: 0 }) as unknown as NonNullable<Parameters<typeof collectionStatus>[2]>;
const album = { kind: 'album', id: 'A', name: 'A', trackIds: ['1', '2'] } as DownloadGroup;
const list = { kind: 'playlist', id: 'P' } as const;

it('a playlist whose songs are here only for an album is not shown as downloaded', () => {
  expect(collectionStatus(list, tracks, state([album]))).toMatchObject({ done: 0, total: 2, active: false });
  expect(collectionStatus({ kind: 'album', id: 'A' }, tracks, state([album]))).toMatchObject({ done: 2, total: 2 });
});

it('counts its own download and songs downloaded one by one', () => {
  expect(collectionStatus(list, tracks, state([album, { ...list, name: 'P', trackIds: ['1'] } as DownloadGroup, { kind: 'single', id: 'single', name: '', trackIds: ['2'] } as unknown as DownloadGroup]))).toMatchObject({ done: 2, total: 2 });
});
