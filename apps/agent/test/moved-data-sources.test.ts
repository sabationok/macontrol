import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dataPart } from '../src/modules/helpers/data-part';
import { keepersRulesParts } from '../src/modules/keepers/helpers/keepers-rules-live';
import { awakeDataSource, AWAKE_DATA } from '../src/modules/awake/constants/awake-data';
import { sleepDataSource, SLEEP_DATA } from '../src/modules/sleep/constants/sleep-data';
import { botDataSource, BOT_DATA } from '../src/modules/bot/constants/bot-data';
import { keepersDataSource, KEEPERS_DATA } from '../src/modules/keepers/constants/keepers-data';
import { debugDataSource, DEBUG_DATA } from '../src/debug/constants/debug-data';

test('source ids are <module>.<name>', () => {
  assert.equal(awakeDataSource(AWAKE_DATA.history), 'awake.history');
  assert.equal(sleepDataSource(SLEEP_DATA.history), 'sleep.history');
  assert.equal(botDataSource(BOT_DATA.journal), 'bot.journal');
  assert.equal(keepersDataSource(KEEPERS_DATA.rules), 'keepers.rules');
  assert.equal(debugDataSource(DEBUG_DATA.recordsMac), 'debug.records.mac');
});

test('a part returns props of one node, an unknown part returns null', () => {
  const parts = keepersRulesParts([]);
  assert.deepEqual(dataPart(parts, { part: 'items' }), { items: [] });
  assert.deepEqual(dataPart(parts, { part: 'title' }), { title: 'Правила програм · 0' });
  assert.equal(dataPart(parts, { part: 'nope' }), null);
  assert.equal(dataPart(parts, {}), null);
});
