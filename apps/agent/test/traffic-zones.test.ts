import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STAT_SUBJECT_NONE, type TrafficProcessSample } from '@macontrol/contracts';
import { MemoryStatsHotBuffer } from '../src/stats/adapters/memory-stats-hot-buffer';
import { ModuleEventsService } from '../src/common/events/module-events.service';
import { StatsService } from '../src/stats';
import { TRAFFIC_STAT_NS } from '../src/traffic/constants/traffic';
import { TrafficService } from '../src/traffic/services/traffic.service';

const now = new Date(2026, 11, 12, 12);
const earlier = new Date(now.getTime() - 60_000);

function ingest(before: TrafficProcessSample, after: TrafficProcessSample, costly = true) {
  const stats = new StatsService({
    addBatch() {},
    sumCells: () => [],
    sumSeries: () => [],
    exists: () => false,
    delete() {},
  }, new MemoryStatsHotBuffer());
  const traffic = new TrafficService(stats, new ModuleEventsService());
  traffic.setCostly(costly);
  traffic.ingest({ at: earlier.toISOString(), processes: [before] });
  traffic.ingest({ at: now.toISOString(), processes: [after] });
  const metrics = (subjectType: string, seriesKey: string) =>
    stats.localDays({ namespace: TRAFFIC_STAT_NS, subjectType, seriesKey }, 1, now)[0].metrics;
  return { traffic, metrics };
}

const emptyProcess = { pid: 1, name: 'node', bytesIn: 0, bytesOut: 0 };

test('loopback-only traffic stays out of app usage and costly accounting', () => {
  const { traffic, metrics } = ingest(emptyProcess, {
    ...emptyProcess, bytesIn: 20, bytesOut: 10,
    sockets: [{ key: 'local', zone: 'mac', bytesIn: 20, bytesOut: 10 }],
  });
  assert.deepEqual(traffic.apps(now), []);
  assert.deepEqual(traffic.days(now).today, { in: 0, out: 0, costly: 0 });
  assert.deepEqual(metrics(STAT_SUBJECT_NONE, 'costly'), {});
  assert.deepEqual(metrics('zone', 'zone.mac'), { total: { in: 20, out: 10 } });
});

test('mixed traffic uses socket deltas by key and counts new sockets from zero', () => {
  const { traffic, metrics } = ingest({
    ...emptyProcess, bytesIn: 100, bytesOut: 100,
    sockets: [
      { key: 'local', zone: 'mac', bytesIn: 90, bytesOut: 75 },
      { key: 'remote', zone: 'internet', bytesIn: 10, bytesOut: 25 },
    ],
  }, {
    ...emptyProcess, bytesIn: 160, bytesOut: 155,
    sockets: [
      { key: 'peer', zone: 'lan', bytesIn: 20, bytesOut: 15 },
      { key: 'remote', zone: 'internet', bytesIn: 40, bytesOut: 60 },
      { key: 'local', zone: 'mac', bytesIn: 100, bytesOut: 80 },
    ],
  });
  assert.deepEqual(metrics('zone', 'zone.mac'), { total: { in: 10, out: 5 } });
  assert.deepEqual(metrics('zone', 'zone.lan'), { total: { in: 20, out: 15 } });
  assert.deepEqual(metrics('zone', 'zone.internet'), { total: { in: 30, out: 35 } });
  assert.deepEqual(metrics(STAT_SUBJECT_NONE, 'costly'), { node: { in: 30, out: 35 } });
  assert.deepEqual(traffic.apps(now), [{ name: 'node', in: 30, out: 35, costly: 65 }]);
  assert.deepEqual(traffic.days(now).today, { in: 30, out: 35, costly: 65 });
});

test('a socket counter reset skips both directions and the remainder is clamped per direction', () => {
  const { metrics } = ingest({
    ...emptyProcess, bytesIn: 100, bytesOut: 100,
    sockets: [{ key: 'reset', zone: 'lan', bytesIn: 30, bytesOut: 10 }],
  }, {
    ...emptyProcess, bytesIn: 150, bytesOut: 120,
    sockets: [
      { key: 'reset', zone: 'lan', bytesIn: 1, bytesOut: 40 },
      { key: 'local', zone: 'mac', bytesIn: 35, bytesOut: 25 },
    ],
  }, false);
  assert.deepEqual(metrics('zone', 'zone.lan'), {});
  assert.deepEqual(metrics('zone', 'zone.mac'), { total: { in: 35, out: 25 } });
  assert.deepEqual(metrics('zone', 'zone.internet'), { total: { in: 15 } });
  assert.deepEqual(metrics(STAT_SUBJECT_NONE, 'free'), { node: { in: 15 } });
});

test('reports from old workers count all process deltas as internet traffic', () => {
  const { metrics } = ingest(
    { ...emptyProcess, bytesIn: 100, bytesOut: 40 },
    { ...emptyProcess, bytesIn: 125, bytesOut: 55 },
    false,
  );
  assert.deepEqual(metrics('zone', 'zone.internet'), { total: { in: 25, out: 15 } });
  assert.deepEqual(metrics(STAT_SUBJECT_NONE, 'free'), { node: { in: 25, out: 15 } });
});
