import { passGate } from './tapGate';

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.runAllTimers();
  jest.useRealTimers();
});

it('lets one tap through while a screen opens', () => {
  expect(passGate()).toBe(true);
  expect(passGate()).toBe(false);
  jest.advanceTimersByTime(400);
  expect(passGate()).toBe(false);
});

it('opens again afterwards', () => {
  expect(passGate()).toBe(true);
  jest.advanceTimersByTime(1);
  jest.advanceTimersByTime(700);
  expect(passGate()).toBe(true);
});
