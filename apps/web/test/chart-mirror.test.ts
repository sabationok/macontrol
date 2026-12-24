import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MIRROR_HEIGHT, mirrorGeometry } from '../src/ui-shim/chart-mirror.ts';

const points = [
  { start: '2026-12-18T10:00:00Z', value: 100, series: 'Прийнято' },
  { start: '2026-12-18T10:00:00Z', value: 10, series: 'Віддано' },
  { start: '2026-12-18T11:00:00Z', value: 50, series: 'Прийнято' },
  { start: '2026-12-18T11:00:00Z', value: 20, series: 'Віддано' },
];

describe('mirror chart geometry', () => {
  const geo = mirrorGeometry(points, ['Віддано']);
  const zero = MIRROR_HEIGHT / 2;
  it('draws the below series under the zero line, the rest above', () => {
    for (const b of geo.bars) {
      if (b.side === 'down') assert.ok(b.y >= zero, 'below starts at or under zero');
      else assert.ok(b.y + b.height <= zero + 1e-9, 'above ends at or over zero');
    }
    assert.equal(geo.bars.filter((b) => b.side === 'down').length, 2);
  });
  it('scales each side by its own maximum', () => {
    assert.equal(geo.upMax, 100);
    assert.equal(geo.downMax, 20);
    const top = geo.bars.find((b) => b.series === 'Прийнято' && b.index === 0)!;
    const low = geo.bars.find((b) => b.series === 'Віддано' && b.index === 1)!;
    assert.equal(top.height, low.height);
  });
  it('stacks one side from zero outward', () => {
    const stacked = mirrorGeometry([...points, { start: points[0].start, value: 100, series: 'Інше' }], ['Віддано']);
    const [a, b] = stacked.bars.filter((x) => x.index === 0 && x.side === 'up');
    assert.ok(Math.abs(a.y + a.height - zero) < 1e-9 || Math.abs(b.y + b.height - zero) < 1e-9);
    assert.equal(stacked.upMax, 200);
  });
  it('limit lifts the upper scale only', () => {
    assert.equal(mirrorGeometry(points, ['Віддано'], { limit: 400 }).upMax, 400);
    assert.equal(mirrorGeometry(points, ['Віддано'], { limit: 400 }).downMax, 20);
  });
});
