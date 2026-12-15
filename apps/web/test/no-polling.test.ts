import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

const SRC = join(import.meta.dirname, '..', 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** Таймери, що не ходять у мережу: годинник сесії на екрані (локальний розрахунок від `serverTime`). */
const UI_CLOCKS = new Set(['sdui/timer-model.ts', 'sdui/node-view.tsx']);

describe('web runtime: no polling (spec state-shape-spec.md 4б.0)', () => {
  const sources = files(SRC).map((path) => ({ path: relative(SRC, path), text: readFileSync(path, 'utf8') }));

  it('has no setInterval outside the on-screen clocks and SSE keep-alive', () => {
    const hits = sources.filter(({ path, text }) => text.includes('setInterval') && path !== 'server/store/ui-events.ts' && !UI_CLOCKS.has(path)).map(({ path }) => path);
    assert.deepEqual(hits, []);
  });

  it('has no POLL_MS, intervalMs or usePolling', () => {
    const hits = sources.filter(({ text }) => /POLL_MS|intervalMs|usePolling/.test(text)).map(({ path }) => path);
    assert.deepEqual(hits, []);
  });

  it('on-screen clocks and SSE keep-alive never touch the network', () => {
    for (const path of [...UI_CLOCKS, 'server/store/ui-events.ts']) {
      const text = sources.find((source) => source.path === path)?.text ?? '';
      assert.ok(!/\bfetch\(|callAgent|streamAgent/.test(text), path);
    }
  });

  it('a fetch never sits in a loop with a timer sleep', () => {
    // `while (...) { ... fetch ... setTimeout ... }` — повтор запиту за паузою.
    const loops = sources.filter(({ path, text }) => {
      if (path.startsWith('server/') || path.startsWith('app/api/')) return false;
      return /while\s*\([^)]*\)\s*\{[^}]*(fetch|callAgent)[^}]*setTimeout/s.test(text);
    }).map(({ path }) => path);
    assert.deepEqual(loops, []);
  });
});
