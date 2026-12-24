import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { reduceTimeKey, timeEntry, type TimeEntry } from '../src/ui-shim/time-keys.ts';

const press = (entry: TimeEntry, ...keys: string[]) => keys.reduce((e, k) => reduceTimeKey(e, k).entry, entry);

describe('TimeField keys', () => {
  it('a digit above 2 fills the hour and moves to minutes', () => {
    const e = press(timeEntry(0, 0), '7');
    assert.deepEqual([e.hour, e.segment], [7, 'minute']);
  });
  it('two hour digits move to minutes', () => {
    const e = press(timeEntry(0, 0), '1', '4');
    assert.deepEqual([e.hour, e.segment], [14, 'minute']);
  });
  it('the hour is capped at 23', () => assert.equal(press(timeEntry(0, 0), '2', '9').hour, 23));
  it('minutes take two digits and stay on minutes', () => {
    const e = press(timeEntry(0, 0), 'ArrowRight', '3', '5');
    assert.deepEqual([e.minute, e.segment], [35, 'minute']);
  });
  it('arrows wrap 23 → 0 and 59 → 0', () => {
    assert.equal(press(timeEntry(23, 0), 'ArrowDown').hour, 0);
    assert.equal(press(timeEntry(0, 0), 'ArrowUp').hour, 23);
    assert.equal(press(timeEntry(0, 59), 'ArrowRight', 'ArrowDown').minute, 0);
  });
  it('Tab, Shift+Tab and arrows switch the segment', () => {
    assert.equal(press(timeEntry(1, 1), 'Tab').segment, 'minute');
    assert.equal(reduceTimeKey({ ...timeEntry(1, 1), segment: 'minute' }, 'Tab', true).entry.segment, 'hour');
    assert.equal(press(timeEntry(1, 1), 'ArrowRight').segment, 'minute');
    assert.equal(press(timeEntry(1, 1), 'ArrowRight', 'ArrowLeft').segment, 'hour');
  });
  it('Tab on the last segment is left to the browser', () => {
    assert.equal(reduceTimeKey({ ...timeEntry(1, 1), segment: 'minute' }, 'Tab').handled, false);
  });
  it('Enter confirms the entry, Esc closes it unchanged', () => {
    const e = timeEntry(9, 5);
    assert.equal(reduceTimeKey(e, 'Enter').effect, 'confirm');
    const esc = reduceTimeKey(e, 'Escape');
    assert.equal(esc.effect, 'close');
    assert.deepEqual(esc.entry, e);
  });
  it('unknown keys are not handled', () => assert.equal(reduceTimeKey(timeEntry(1, 1), 'x').handled, false));
});
