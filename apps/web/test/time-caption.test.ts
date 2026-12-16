import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatSpan, parseTime, timeCaption } from '../src/ui-shim/time-caption.ts';

const at = (h: number, m: number) => new Date(2026, 11, 16, h, m, 30);

describe('time caption', () => {
  it('today while still ahead', () => assert.equal(timeCaption(10, 0, at(9, 1)), 'Сьогодні · 59 хв'));
  it('tomorrow when not ahead', () => assert.equal(timeCaption(9, 0, at(9, 50)), 'Завтра · 23 г 10 хв'));
  it('the same minute rolls to tomorrow', () => assert.equal(timeCaption(9, 50, at(9, 50)), 'Завтра · 24 г'));
  it('whole hours have no minutes', () => assert.equal(formatSpan(120), '2 г'));
  it('parses HH:MM only', () => {
    assert.deepEqual(parseTime('07:05'), { hour: 7, minute: 5 });
    assert.equal(parseTime('24:00'), null);
    assert.equal(parseTime('7'), null);
    assert.equal(parseTime(undefined), null);
  });
});

import { savedCaption } from '../src/ui-shim/time-caption.ts';
describe('saved caption', () => {
  it('is built from the server day and minutes', () => {
    assert.equal(savedCaption('today', 59), 'Сьогодні · 59 хв');
    assert.equal(savedCaption('tomorrow', 1390), 'Завтра · 23 г 10 хв');
    assert.equal(savedCaption(null, null), undefined);
  });
});
