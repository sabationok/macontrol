import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

/**
 * Форма AppState (spec `docs/state-shape-spec.md`, крок 4б): статистика, історії, журнали й записи — не стейт, їх вантажить
 * вузол. Фікстура — стейт сервера з mock-worker (`apps/agent/preview/mock-worker.mjs`) на свіжій БД, після переносу в `data`.
 */
const state = JSON.parse(readFileSync(join(process.cwd(), 'test', 'fixtures', 'state-mock-worker.json'), 'utf8')) as Record<string, unknown>;

/** Найбільший масив у стейті: короткі меню дій і довідники можуть лишатись, списки записів — ні. */
const MAX_ARRAY_LENGTH = 12;
/** Бюджет стейту. TODO(step 4b): довести до 20 КБ (spec), коли `server.banners`, `telegram.view.notificationHints` і дії пересядуть на запити. */
const STATE_BUDGET_BYTES = 27_000;

const isSeries = (value: unknown[]) => value.length > 2 && value.every((item) => typeof item === 'number');

function walk(value: unknown, path: string, visit: (path: string, array: unknown[]) => void): void {
  if (Array.isArray(value)) {
    visit(path, value);
    value.forEach((item, index) => walk(item, `${path}[${index}]`, visit));
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) walk(child, path ? `${path}.${key}` : key, visit);
  }
}

test('state fits the budget', () => {
  assert.ok(JSON.stringify(state).length < STATE_BUDGET_BYTES, `state is ${JSON.stringify(state).length} bytes`);
});

test('no state branch holds a long array or a numeric series', () => {
  const bad: string[] = [];
  walk(state, '', (path, array) => {
    if (array.length > MAX_ARRAY_LENGTH) bad.push(`${path}: ${array.length} items`);
    if (isSeries(array)) bad.push(`${path}: numeric series`);
  });
  assert.deepEqual(bad, []);
});

test('moved lists are not in the state', () => {
  const found: string[] = [];
  for (const [branch, value] of Object.entries(state)) {
    const view = (value as { view?: Record<string, unknown> }).view ?? {};
    for (const key of ['history', 'log', 'journal', 'records', 'audiences', 'rules', 'items', 'events']) if (key in view) found.push(`${branch}.view.${key}`);
  }
  assert.deepEqual(found, []);
});
