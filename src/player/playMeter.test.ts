import type { Track } from '../youtube/models';
import { countAfter, PlayMeter, type Listened } from './playMeter';

const t = (id: string, durationSec = 200): Track => ({ kind: 'track', id, title: id, artists: [], artwork: [], durationSec });
const q = [t('a'), t('b'), t('c')];

function rig() {
  const out: Listened[] = [];
  const meter = new PlayMeter((l) => out.push(l));
  let now = 0;
  let index = 0;
  let queue = q;
  let position = 0;
  const push = () => meter.update({ queue, index, position, duration: queue[index].durationSec! }, now);
  return {
    out,
    meter,
    play: (sec: number) => {
      for (let i = 0; i < sec; i++) {
        now += 1000;
        position += 1;
        push();
      }
    },
    seek: (p: number) => ((position = p), (now += 250), push()),
    go: (i: number, list = queue) => ((index = i), (queue = list), (position = 0), push()),
    sum: (id: string) => out.filter((l) => l.track.id === id).reduce((a, l) => ({ plays: a.plays + l.plays, skips: a.skips + l.skips, seconds: a.seconds + l.seconds }), { plays: 0, skips: 0, seconds: 0 }),
  };
}

it('counts after half the song, at most 4 minutes', () => {
  expect(countAfter(200)).toBe(100);
  expect(countAfter(3600)).toBe(240);
  expect(countAfter(0)).toBe(60);
});

it('reports a play once, as soon as it counts, and the rest of the time when the song ends', () => {
  const r = rig();
  r.go(0);
  r.play(99);
  expect(r.out).toEqual([]);
  r.play(1);
  expect(r.sum('a')).toEqual({ plays: 1, skips: 0, seconds: 100 });
  r.play(99);
  r.go(1);
  expect(r.sum('a')).toEqual({ plays: 1, skips: 0, seconds: 199 });
});

it('Next early is a skip; picking another song or a new queue is not', () => {
  const r = rig();
  r.go(0);
  r.play(10);
  r.go(1);
  expect(r.sum('a').skips).toBe(1);
  r.play(10);
  r.go(0);
  expect(r.sum('b')).toEqual({ plays: 0, skips: 0, seconds: 10 });
  r.play(10);
  r.go(1, [t('x'), t('y')]);
  expect(r.sum('a').skips).toBe(1);
});

it('a song that never played is not a skip, and leaving after 30 s is not either', () => {
  const r = rig();
  r.go(0);
  r.go(1);
  r.play(40);
  r.go(2);
  expect(r.out.every((l) => !l.skips)).toBe(true);
});

it('seeking adds no listening time', () => {
  const r = rig();
  r.go(0);
  r.play(5);
  r.seek(190);
  r.play(5);
  r.go(1);
  expect(r.sum('a')).toEqual({ plays: 0, skips: 1, seconds: 10 });
});

it('repeat one counts every round', () => {
  const r = rig();
  r.go(0);
  r.play(199);
  r.seek(0.2);
  r.play(199);
  expect(r.sum('a').plays).toBe(2);
});

it('seeking back to the start mid-song is the same play', () => {
  const r = rig();
  r.go(0);
  r.play(120);
  r.seek(0);
  r.play(120);
  expect(r.sum('a').plays).toBe(1);
});
