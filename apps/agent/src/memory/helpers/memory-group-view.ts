import type { UiDonutSlice, UiTone } from '@macontrol/contracts';
import type { MemoryGroup, MemoryProcess } from '../types/memory-sample.types';
import { formatCpu } from './format-cpu';
import { formatGb } from './format-gb';
import { pluralUk } from './plural-uk';

const PROCESS_FORMS = ['процес', 'процеси', 'процесів'] as const;
const ROW_GROWTH_MIN_BYTES = 0.2 * 1024 ** 3;
const ROW_GROWTH_RATIO = 0.2;
const WARNING_TONES = new Set<UiTone>(['yellow', 'orange', 'red']);

export interface MemoryRowTrend {
  fromBytes: number;
  toBytes: number;
  peakBytes: number;
}

export type MemoryRowTrendLookup = (appKey: string, groupKey: string, rowId: string) => MemoryRowTrend | null;

/** Що це за процес, з його назви й аргументів. Застосунок — усе, що не обгортка, не вочер і не MCP. */
export type MemoryProcessKind = 'app' | 'wrapper' | 'watcher' | 'mcp';

const WRAPPERS = new Set(['pnpm', 'npm', 'npx', 'yarn', 'corepack', 'dev-dashboard', 'sh', 'zsh', 'bash', 'concurrently', 'turbo']);
const KIND_CHIP: Record<MemoryProcessKind, string | undefined> = { app: undefined, wrapper: 'обгортка', watcher: 'вочер', mcp: 'MCP' };
const KIND_TONE: Record<MemoryProcessKind, UiTone> = { app: 'accent', wrapper: 'indigo', watcher: 'yellow', mcp: 'gray' };
export const MEMORY_MCP_GROUP = 'MCP-сервери';

/**
 * Назва для людини. `node -e "…"` воркер віддає шматком коду замість файлу: такий процес — «node -e» без аргументів.
 */
export function memoryProcessName(name: string): string {
  return /^[\w.@/+-]+$/.test(name) ? name : 'node -e';
}

export function memoryProcessKind(process: MemoryProcess, groupTitle: string): MemoryProcessKind {
  if (groupTitle === MEMORY_MCP_GROUP || /mcp/i.test(process.name) || /mcp/i.test(process.args)) return 'mcp';
  if (WRAPPERS.has(process.name)) return 'wrapper';
  if (/(^|\s)(--watch|-w|watch)(\s|$)/.test(process.args) || /:watch\b/.test(process.args)) return 'watcher';
  return 'app';
}

const UI_SCRIPTS = /^(vite|next|webpack|astro|nuxt|storybook|remix)$/;
const API_SCRIPTS = /^(main|server|api|app|index)$/;

/** Мітка рядка: тип для обгорток, вочерів і MCP; для самого застосунку — UI чи API, якщо видно з назви. */
function chipOf(row: Pick<Row, 'kind' | 'name'>): string | undefined {
  if (row.kind !== 'app') return KIND_CHIP[row.kind];
  return UI_SCRIPTS.test(row.name) ? 'UI' : API_SCRIPTS.test(row.name) ? 'API' : undefined;
}

/** «15 хв», «2 год», «3 дні» від старту. */
function ageLabel(startedAt: number | null, now: number): string | null {
  if (startedAt === null) return null;
  const minutes = Math.max(0, Math.round((now - startedAt * 1000) / 60_000));
  if (minutes < 60) return `${minutes} хв`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} год`;
  const days = Math.round(hours / 24);
  return `${days} ${pluralUk(days, ['день', 'дні', 'днів'])}`;
}

/** Поля для порядку списку процесів на клієнті (`PROCESS_SORTING`); процесора немає — поле не шлеться, рядок унизу. */
export function sortData(bytes: number, cpu: number | null): Record<string, number> {
  return cpu === null ? { bytes } : { bytes, cpu };
}

/** Процесор рядка: сума процесів з відомою цифрою; жодної цифри — `null`. */
export function rowCpu(members: MemoryProcess[]): number | null {
  const known = members.filter((member) => member.cpu !== null);
  return known.length ? known.reduce((total, member) => total + (member.cpu ?? 0), 0) : null;
}

interface Row {
  id: string;
  kind: MemoryProcessKind;
  name: string;
  bytes: number;
  members: MemoryProcess[];
}

/**
 * Рядки групи: однакові обгортки (pnpm, dev-dashboard…) — один рядок з лічильником; решта — по процесу, а зовсім
 * однакові (та сама назва, аргументи й папка) теж разом.
 */
export function memoryGroupRows(group: MemoryGroup): Row[] {
  const rows = new Map<string, Row>();
  for (const process of group.members) {
    const kind = memoryProcessKind(process, group.title);
    const id = kind === 'wrapper' ? process.name : `${process.name} ${process.args} ${process.folder ?? ''}`.trim();
    const row = rows.get(id) ?? { id, kind, name: process.name, bytes: 0, members: [] };
    row.bytes += process.bytes;
    row.members.push(process);
    rows.set(id, row);
  }
  return [...rows.values()].sort((a, b) => b.bytes - a.bytes);
}

/** Години від старту найстарішого процесу з відомим часом запуску. */
export function memoryUptimeHours(members: MemoryProcess[], now: number): number | null {
  const oldest = Math.min(...members.map((member) => member.startedAt ?? Number.POSITIVE_INFINITY));
  return Number.isFinite(oldest) ? Math.max(0, (now - oldest * 1000) / 3_600_000) : null;
}

export function memorySummaryTile(bytes: number, processes: number, hours: number | null) {
  return {
    bytes: formatGb(bytes).replace(' ГБ', ''),
    processes: String(processes),
    uptime: hours === null ? '—' : hours.toLocaleString('uk-UA', { maximumFractionDigits: hours < 10 ? 1 : 0 }),
  };
}

function sum(rows: Row[]): number {
  return rows.reduce((total, row) => total + row.bytes, 0);
}

function names(rows: Row[]): string {
  return [...new Set(rows.map((row) => row.name))].slice(0, 4).join(', ');
}

/** `memory.view.app.<app>.group.<key>.*` для сторінки групи. */
export function memoryGroupView(group: MemoryGroup, now: number, trend?: (rowId: string) => MemoryRowTrend | null): Record<string, unknown> {
  const rows = memoryGroupRows(group);
  const own = rows.filter((row) => row.kind === 'app');
  const tooling = rows.filter((row) => row.kind === 'wrapper' || row.kind === 'watcher');
  const listed = sum(rows) || 1;
  return {
    title: group.title,
    tile: memorySummaryTile(group.bytes, group.processes, memoryUptimeHours(group.members, now)),
    total: formatGb(group.bytes),
    totalHint: `${group.processes} ${pluralUk(group.processes, PROCESS_FORMS)}`,
    own: own.length ? formatGb(sum(own)) : '—',
    ownHint: names(own),
    tooling: tooling.length ? formatGb(sum(tooling)) : '—',
    toolingHint: names(tooling),
    items: rows.map((row) => {
      const count = row.members.length;
      const oldest = Math.min(...row.members.map((process) => process.startedAt ?? Number.POSITIVE_INFINITY));
      const age = ageLabel(Number.isFinite(oldest) ? oldest : null, now);
      const first = row.members[0];
      const hint =
        count > 1
          ? [`${count} ${pluralUk(count, PROCESS_FORMS)}`, row.kind === 'wrapper' ? [...new Set(row.members.map((process) => process.args).filter(Boolean))].slice(0, 3).join(', ') : first.folder, age ? `найстаріший ${age}` : null]
          : [first.folder === '.' ? 'корінь проєкту' : first.folder, age];
      const cpu = rowCpu(row.members);
      if (cpu !== null) hint.push(`процесор ${formatCpu(cpu)}`);
      let tone = KIND_TONE[row.kind];
      const growth = trend?.(row.id);
      if (growth && growth.toBytes - growth.fromBytes >= Math.max(ROW_GROWTH_MIN_BYTES, growth.fromBytes * ROW_GROWTH_RATIO)) {
        hint.push(`виріс з ${formatGb(growth.fromBytes)} до ${formatGb(growth.toBytes)} за годину`);
        if (!WARNING_TONES.has(tone)) tone = 'orange';
      }
      return {
        id: row.id,
        label: row.kind === 'wrapper' || !first.args ? row.name : `${row.name} ${first.args}`,
        hint: hint.filter(Boolean).join(' · '),
        value: formatGb(row.bytes),
        tone,
        share: row.bytes / listed,
        data: sortData(row.bytes, cpu),
        ...(chipOf(row) ? { chip: chipOf(row) } : {}),
      };
    }),
    slices: rows.map(
      (row): UiDonutSlice => ({
        id: row.id,
        label: row.name,
        value: row.bytes,
        valueLabel: formatGb(row.bytes),
        tone: KIND_TONE[row.kind],
        hint: row.members.length > 1 ? String(row.members.length) : undefined,
      }),
    ),
  };
}
