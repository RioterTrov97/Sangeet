import { act, create } from 'react-test-renderer';
import { ActivityIndicator } from 'react-native';
import { setPlayerState, usePlayerStore } from '../player/store';
import type { Track } from '../youtube/models';
import { MiniPlayer } from './MiniPlayer';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: { View }, useAnimatedStyle: () => ({}) };
});
jest.mock('react-native-unistyles', () => ({ StyleSheet: { create: (s: unknown) => (typeof s === 'function' ? {} : s), absoluteFill: {} } }));
jest.mock('./Icon', () => ({ Icon: ({ name }: { name: string }) => `icon:${name}` }));
jest.mock('./Artwork', () => ({ Artwork: () => null }));
jest.mock('./Controls', () => ({ IconButton: () => null }));
jest.mock('./Glass', () => ({ Glass: ({ children }: { children: unknown }) => children }));
jest.mock('./SwipeSkip', () => ({ SwipeSkip: ({ children }: { children: unknown }) => children }));
jest.mock('./haptic', () => ({ tap: jest.fn() }));
jest.mock('./closeMini', () => ({ closeMiniPlayer: jest.fn() }));
jest.mock('./floating', () => ({ MINI_H: 64 }));
jest.mock('./palette/animated', () => ({ usePaletteColor: () => ({ value: '#000' }) }));
jest.mock('./palette/store', () => ({ usePalette: () => ({ accent: '#f00', onAccent: '#fff' }) }));
jest.mock('../remote/DeviceButton', () => ({ OutputButton: () => null }));
jest.mock('../remote/phone', () => ({ useRemote: () => undefined }));
jest.mock('../player', () => ({ ...jest.requireActual('../player/store'), skipNext: jest.fn(), togglePlay: jest.fn(), useProgress: () => ({ position: 0, duration: 0 }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const track: Track = { kind: 'track', id: 'a', title: 'A', artists: [], artwork: [] };

const mounted: ReturnType<typeof create>[] = [];

function render() {
  let root!: ReturnType<typeof create>;
  act(() => void (root = create(<MiniPlayer />)));
  mounted.push(root);
  return root;
}

afterEach(() => act(() => mounted.splice(0).forEach((r) => r.unmount())));

beforeEach(() => usePlayerStore.setState({ queue: [track], index: 0, starting: false, status: 'paused' }));

describe('MiniPlayer play button', () => {
  it('shows the spinner instead of the play icon while starting', () => {
    setPlayerState({ starting: true });
    const root = render();
    expect(root.root.findAllByType(ActivityIndicator)).toHaveLength(1);
    expect(JSON.stringify(root.toJSON())).not.toContain('icon:play.fill');
  });

  it('returns to the play icon after a failure or pause', () => {
    setPlayerState({ starting: true });
    const root = render();
    act(() => setPlayerState({ status: 'paused' }));
    expect(root.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    expect(JSON.stringify(root.toJSON())).toContain('icon:play.fill');
  });

  it('shows pause once playing', () => {
    setPlayerState({ status: 'playing' });
    expect(JSON.stringify(render().toJSON())).toContain('icon:pause.fill');
  });
});
