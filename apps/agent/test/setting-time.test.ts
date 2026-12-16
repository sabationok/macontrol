import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TimeSetting } from '@macontrol/contracts';
import { isValidSettingValue } from '../src/modules/helpers/is-valid-setting-value';

const definition: TimeSetting = {
  type: 'time',
  key: 'startAt',
  label: 'Початок',
  default: '08:00',
};

test('validates time setting values as HH:MM', () => {
  for (const value of ['08:45', '23:59']) assert.equal(isValidSettingValue(definition, value), true);
  for (const value of ['24:00', '8:45', '12:60', 5]) assert.equal(isValidSettingValue(definition, value), false);
});
