import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { openLiveStream } from '../src/common/helpers/live-stream';

class FakeRes extends EventEmitter {
  writableLength = 0;
  destroyed = false;
  accept = false;
  status() { return this; }
  setHeader() {}
  flushHeaders() {}
  write(line: string) {
    this.writableLength += line.length;
    return this.accept;
  }
  destroy() { this.destroyed = true; }
}

function setup(clock = { t: 0 }) {
  const req = Object.assign(new EventEmitter(), { originalUrl: '/api/ui/live' });
  const res = new FakeRes();
  const warns: string[] = [];
  const stream = openLiveStream(req as unknown as Request, res as unknown as Response, {
    contentType: 'application/x-ndjson',
    maxBufferedBytes: 100,
    maxStallMs: 1000,
    logger: { warn: (m) => warns.push(m) },
    now: () => clock.t,
  });
  return { req, res, stream, warns, clock };
}

test('буфер понад ліміт: потік знищується, write далі false, onClose один раз', () => {
  const { res, stream, warns } = setup();
  let closed = 0;
  stream.onClose(() => closed++);
  stream.write('x'.repeat(60));
  stream.write('x'.repeat(60));
  assert.equal(res.destroyed, false);
  assert.equal(stream.write('y'), false);
  assert.equal(res.destroyed, true);
  assert.equal(stream.write('z'), false);
  assert.equal(closed, 1);
  assert.equal(warns.length, 1);
});

test('backpressure довше за maxStallMs закриває потік, drain скидає відлік', () => {
  const { res, stream, clock } = setup();
  stream.write('a');
  clock.t = 900;
  assert.equal(stream.write('b'), false);
  assert.equal(res.destroyed, false);
  res.emit('drain');
  clock.t = 5000;
  stream.write('c');
  clock.t = 5500;
  stream.write('d');
  assert.equal(res.destroyed, false);
  clock.t = 6500;
  stream.write('e');
  assert.equal(res.destroyed, true);
});

test('close запиту викликає onClose один раз', () => {
  const { req, stream } = setup();
  let closed = 0;
  stream.onClose(() => closed++);
  req.emit('close');
  req.emit('close');
  assert.equal(closed, 1);
});
