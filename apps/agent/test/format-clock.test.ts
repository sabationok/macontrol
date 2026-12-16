import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatClock, sessionEndClock, sessionEndView } from '../src/mac-sessions/helpers/format-clock';

const at = (hours: number, minutes: number, seconds = 0) => new Date(2026, 11, 16, hours, minutes, seconds, 0);

test('formatClock gives zero-padded 24h HH:MM', () => {
  assert.equal(formatClock(at(0, 5)), '00:05');
  assert.equal(formatClock(at(23, 59)), '23:59');
});

test('sessionEndClock: running uses the end, paused adds the remainder, no session is null', () => {
  const now = at(10, 0);
  assert.equal(sessionEndClock(null, now), null);
  assert.equal(sessionEndClock({ endsAt: at(14, 30).toISOString(), remainingSeconds: null }, now), '14:30');
  assert.equal(sessionEndClock({ endsAt: null, remainingSeconds: 90 * 60 }, now), '11:30');
  assert.equal(sessionEndClock({ endsAt: null, remainingSeconds: null }, now), null);
  assert.equal(sessionEndClock({ endsAt: 'bad', remainingSeconds: null }, now), null);
});

test('sessionEndView: day and minutes of the current end on the server clock', () => {
  const now = at(23, 0);
  assert.deepEqual(sessionEndView(null, now), { endAt: null, endDay: null, endIn: null });
  assert.deepEqual(sessionEndView({ endsAt: at(23, 59).toISOString(), remainingSeconds: null }, now), { endAt: '23:59', endDay: 'today', endIn: 59 });
  assert.deepEqual(sessionEndView({ endsAt: new Date(2026, 11, 17, 1, 10).toISOString(), remainingSeconds: null }, now), { endAt: '01:10', endDay: 'tomorrow', endIn: 130 });
  assert.deepEqual(sessionEndView({ endsAt: null, remainingSeconds: 30 * 60 }, now), { endAt: '23:30', endDay: 'today', endIn: 30 });
  assert.deepEqual(sessionEndView({ endsAt: null, remainingSeconds: 90 * 60 }, now), { endAt: '00:30', endDay: 'tomorrow', endIn: 90 });
  assert.equal(sessionEndView({ endsAt: at(23, 0, 20).toISOString(), remainingSeconds: null }, now).endIn, 1);
});
