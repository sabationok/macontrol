import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { MigrationContext, SqliteDataSource } from '@my-nestjs-kit/sqlite';
import { STAT_SUBJECT_NONE, StatGranularity } from '@macontrol/contracts';
import { baselineMigration } from '../src/database/migrations/2026-11-23-001-baseline.migration';
import { MemoryStatsHotBuffer } from '../src/stats/adapters/memory-stats-hot-buffer';
import { SqliteStatsSnapshotStore } from '../src/stats/adapters/sqlite-stats-snapshot-store';
import { mergeGaugeMetrics } from '../src/stats/helpers/merge-gauge-metrics';
import { MetricSnapshotsRepository } from '../src/stats/repositories/metric-snapshots.repository';
import { StatsService } from '../src/stats/services/stats/stats.service';

import { MEMORY_APP_STAT_NS as namespace } from '../src/memory/constants/memory';
import { SERVER_REQUESTS_STAT_NS } from '../src/server-info/constants/server-stats';

const from = new Date('2026-12-15T12:00:00Z');
const query = { namespace, granularity: StatGranularity.MINUTE, from, to: new Date(+from + 120000), value: 'bytes' };
const periodStart = from.toISOString();

function setup(t: TestContext) {
  const db = new SqliteDataSource({ path: ':memory:' });
  t.after(() => db.close());
  baselineMigration.up(new MigrationContext(db));
  const repo = new MetricSnapshotsRepository(db);
  const buffer = new MemoryStatsHotBuffer();
  const stats = new StatsService(new SqliteStatsSnapshotStore(repo), buffer);
  const record = (bytes: number, ms: number) => stats.recordGaugeSample({ namespace, at: new Date(+from + ms), values: { bytes } });
  return { repo, stats, buffer, record };
}

test('gauge merge preserves extremes and chooses last by sample time in either order', () => {
  const a = { n: 1, sum: 8, min: 8, max: 8, last: 8, lastAt: periodStart };
  const b = { n: 1, sum: 2, min: 2, max: 2, last: 2, lastAt: new Date(+from + 1).toISOString() };
  const expected = { ...b, n: 2, sum: 10, max: 8 };
  assert.deepEqual(mergeGaugeMetrics(a, b), expected);
  assert.deepEqual(mergeGaugeMetrics(b, a), expected);
});

test('out-of-order samples across two flushes, pending reads and empty periods', async (t) => {
  const { stats, record } = setup(t);
  record(2, 200);
  assert.ok(await stats.flush());
  record(8, 100);
  const expected = [{ periodStart, mean: 5, min: 2, max: 8, last: 2 }, null];
  assert.deepEqual(stats.gaugeTimeline(query), expected);
  assert.ok(await stats.flush());
  assert.deepEqual(stats.gaugeTimeline(query), expected);
  assert.deepEqual(stats.timeline(queryWithoutValue()).points[0].metrics, { bytes: { sum: 10, n: 2 } });
  for (const granularity of [StatGranularity.HOUR, StatGranularity.DAY]) {
    assert.equal(stats.gaugeTimeline({ ...query, granularity })[0]?.max, 8);
  }
});

function queryWithoutValue() {
  const { value, ...range } = query;
  return range;
}

test('legacy rows retain the mean without inventing extrema or last', (t) => {
  const { repo, stats } = setup(t);
  repo.addBatch([{ namespace, subjectType: STAT_SUBJECT_NONE, subjectId: null, seriesKey: '',
    granularity: query.granularity, periodStart: from, metrics: { bytes: { sum: 10, n: 2 } } }], periodStart);
  assert.deepEqual(stats.gaugeTimeline(query), [{ periodStart, mean: 5, min: undefined, max: undefined, last: undefined }, null]);
});

test('restore merges zero and negative readings with a newer pending batch', (t) => {
  const { stats, record, buffer } = setup(t);
  record(-4, 20);
  const taken = buffer.take();
  record(0, 10);
  buffer.restore(taken);
  assert.deepEqual(stats.gaugeTimeline(query)[0], { periodStart, mean: -2, min: -4, max: 0, last: -4 });
});

test('SQLite stores plain gauge keys and a millisecond timestamp', async (t) => {
  const { repo, record, stats } = setup(t);
  record(8, 100);
  await stats.flush();
  record(2, 200);
  await stats.flush();
  const [row] = repo.findMany(queryWithoutValue(), { select: ['metrics'] });
  assert.deepEqual(row.metrics.bytes, { n: 2, sum: 10, min: 2, max: 8, last: 2, lastAt: +from + 200 });
});

test('counter statuses with gauge names remain additive across storage and pending reads', async (t) => {
  const { stats } = setup(t);
  const namespace = SERVER_REQUESTS_STAT_NS;
  const metrics = { requests: { min: 1, max: 2, last: 3, lastAt: 4 } };
  stats.increment({ namespace, at: from, metrics });
  await stats.flush();
  stats.increment({ namespace, at: from, metrics });
  const read = () => stats.timeline({ ...queryWithoutValue(), namespace }).points[0].metrics;
  const expected = { requests: { min: 2, max: 4, last: 6, lastAt: 8 } };
  assert.deepEqual(read(), expected);
  await stats.flush();
  assert.deepEqual(read(), expected);
});

test('undeclared and mismatched writes fail before entering the buffer', (t) => {
  const { stats, buffer } = setup(t);
  assert.throws(() => stats.increment({ namespace: 'unknown', metrics: {} }), /Undeclared/);
  assert.throws(() => stats.increment({ namespace, metrics: {} }), /expected counter/);
  assert.throws(() => stats.recordGaugeSample({ namespace: SERVER_REQUESTS_STAT_NS, values: {} }), /expected gauge/);
  assert.equal(buffer.pending.size, 0);
});
