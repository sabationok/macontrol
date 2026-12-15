import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createUiEvents } from '../src/server/store/ui-events.ts';

test('two streams share one subscription until the last close', async (t) => {
  let subscribed = 0;
  let stopped = 0;
  let publish!: (raw: string) => void;
  const open = createUiEvents({
    subscribe(channel, send) {
      assert.equal(channel, 'dev:ui:events');
      subscribed++;
      publish = send;
      return () => { stopped++; };
    },
  }, 'dev:ui:events');
  const first = new AbortController();
  const second = new AbortController();
  t.after(() => { first.abort(); second.abort(); });
  const a = open(first.signal).getReader();
  const b = open(second.signal).getReader();
  assert.equal(subscribed, 1);
  await Promise.all([a.read(), b.read()]);
  const raw = JSON.stringify({ type: 'pulse', at: new Date().toISOString() });
  publish(raw);
  for (const reader of [a, b]) assert.equal(new TextDecoder().decode((await reader.read()).value), `data: ${raw}\n\n`);
  first.abort();
  assert.equal(stopped, 0);
  await b.cancel();
  assert.equal(stopped, 1);
});

test('only another browser reopens a dropped subscription', () => {
  let subscribed = 0;
  let drop!: () => void;
  const open = createUiEvents({
    subscribe(_, __, end) {
      subscribed++;
      drop = end!;
      return () => {};
    },
  }, 'dev:ui:events');
  const controller = new AbortController();
  try {
    open(controller.signal);
    drop();
    assert.equal(subscribed, 1);
    open(controller.signal);
    assert.equal(subscribed, 2);
  } finally {
    controller.abort();
  }
});
