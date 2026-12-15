'use client';
import { instanceDef, INSTANCE_KEY_MAP, type InstanceValue } from './instance-key-map';
import { INSTANCE_MOVES, migrateLocalStorage } from './instance-migration';

/**
 * Instance state цього браузера (localStorage `macontrol:instance:<path>`). Сервер його не знає. Шлях, що мапа
 * відносить до `shared`, або невідомий, тут не читається і не пишеться. Формат: boolean → `true` / `false`,
 * число → рядок, рядок — як є (так само пише Umbra для `theme`), `null` → ключ видалено.
 */
export type InstanceTree = { [name: string]: InstanceValue | InstanceTree };

const PREFIX = 'macontrol:instance:';
const listeners = new Set<() => void>();
let tree: InstanceTree | null = null;
let treeValues: InstanceValue[] = [];

if (typeof window !== 'undefined') migrateLocalStorage(INSTANCE_MOVES);

/**
 * Зміни, які роблять не через `setInstanceState`: Umbra пише `theme` сама (`localStorage.setItem`, потім
 * `data-theme` на <html>). Зміна з іншої вкладки приходить подією `storage`, зміна в цій — через атрибут `data-theme`
 * (він ставиться після запису). Обидва лише повідомляють підписників; значення читаються заново.
 */
let externalSync = false;
function installExternalSync(): void {
  if (externalSync || typeof window === 'undefined') return;
  externalSync = true;
  const notify = () => listeners.forEach((listener) => listener());
  window.addEventListener('storage', (event) => {
    if (event.key?.startsWith(PREFIX)) notify();
  });
  new MutationObserver(notify).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}
installExternalSync();

// Семейства (`notice.*`) сюди не входять: їх ключі — динамічні, читає їх `readNotice` у notice.ts напряму.
const instancePaths = (): string[] =>
  Object.keys(INSTANCE_KEY_MAP).filter((path) => !path.endsWith('.*') && INSTANCE_KEY_MAP[path].where === 'instance');

function decode(raw: string, fallback: InstanceValue): InstanceValue {
  if (typeof fallback === 'boolean') return raw === 'true' ? true : raw === 'false' ? false : fallback;
  if (typeof fallback === 'number') {
    const n = Number(raw);
    return raw !== '' && Number.isFinite(n) ? n : fallback;
  }
  return raw;
}

function readRaw(path: string): InstanceValue {
  const def = instanceDef(path) as NonNullable<ReturnType<typeof instanceDef>>;
  try {
    const raw = localStorage.getItem(PREFIX + path);
    return raw === null ? def.default : decode(raw, def.default);
  } catch {
    return def.default;
  }
}

/**
 * Значення instance-шляху або `undefined` (для `shared` і невідомих шляхів). Без кешу: читає сховище за викликом,
 * тож зміна від Umbra (тема пишеться її кодом) видна одразу; підписка лише на власні `setInstanceState`.
 */
export function getInstanceState(path: string): InstanceValue | undefined {
  if (instanceDef(path)?.where !== 'instance') return undefined;
  return readRaw(path);
}

export function setInstanceState(path: string, value: InstanceValue): void {
  if (instanceDef(path)?.where !== 'instance') return;
  try {
    if (value === null) localStorage.removeItem(PREFIX + path);
    else localStorage.setItem(PREFIX + path, String(value));
  } catch {}
  tree = null;
  listeners.forEach((listener) => listener());
}

export function subscribeInstanceState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Дерево instance-значень для `bind` / `show` (точні ключі мапи, напр. `theme`; `notice.<id>` читає `notice.ts`).
 * Той самий обʼєкт, поки жодне значення не змінилось (і в сховищі, і через `setInstanceState`).
 */
export function instanceStateTree(): InstanceTree {
  const paths = instancePaths();
  const values = paths.map(readRaw);
  if (tree && values.length === treeValues.length && values.every((value, i) => value === treeValues[i])) return tree;
  const next: InstanceTree = {};
  paths.forEach((path, i) => {
    const parts = path.split('.');
    const last = parts.pop() as string;
    let node = next;
    for (const part of parts) {
      node[part] ??= {};
      node = node[part] as InstanceTree;
    }
    node[last] = values[i];
  });
  tree = next;
  treeValues = values;
  return next;
}
