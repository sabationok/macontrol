import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LiveChartsService } from '../src/modules/live-charts.service';

test('summary nests by the id dot segments, matching the bind path', () => {
  const live = new LiveChartsService();
  const path = live.registerSummary('telegram', 'telegram.bot.stats-today', () => ({ 'total-sent': '5', calls: '2' }));
  assert.equal(path, 'telegram.view.summary.telegram.bot.stats-today');
  const summary = live.summaries('telegram') as Record<string, any>;
  assert.equal(summary.telegram.bot['stats-today']['total-sent'], '5');
  assert.deepEqual(Object.keys(summary), ['telegram']);
});
