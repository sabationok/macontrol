import { createHash } from 'node:crypto';
import type { MemoryReport, MemoryReportApp, MemoryReportGroup, MemoryReportPressure } from '@macontrol/contracts';
import { memoryProcessName } from './memory-group-view';
import { MEMORY_SELF_TITLE } from '../constants/memory';
import type { MemoryApp, MemoryGroup, MemoryPressure, MemoryReading, MemorySample } from '../types/memory-sample.types';

const PRESSURE: Record<MemoryReportPressure, MemoryPressure> = { normal: 'normal', warning: 'yellow', critical: 'red' };

/** Ключ програми для id вузла і дії «Закрити»: з назви, лише латиниця, цифри і `-`. */
function appKey(app: MemoryReportApp): string {
  const source = app.bundlePath?.split('/').pop()?.replace(/\.app$/, '') ?? app.title;
  const key = source.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return key || `p-${Buffer.from(source).toString('hex').slice(0, 16)}`;
}

/** Шість hex-символів sha1 від шляху (інакше `.app`, інакше назви): суфікс ключа при колізії слагів. */
function pathHash(app: MemoryReportApp): string {
  return createHash('sha1').update(app.path ?? app.bundlePath ?? app.title).digest('hex').slice(0, 6);
}

/** Сума процесора двох записів: немає в обох — немає (`undefined`), один відсутній — рахується як 0. */
function sumCpu(a?: number | null, b?: number | null): number | undefined {
  if (typeof a !== 'number' && typeof b !== 'number') return undefined;
  return (typeof a === 'number' ? a : 0) + (typeof b === 'number' ? b : 0);
}

const cpuOf = (cpu?: number | null): number | null => (typeof cpu === 'number' && Number.isFinite(cpu) ? cpu : null);

const GROUP_KEYS: Record<string, string> = { 'Без проєкту': 'no-project', 'Інші': 'others', 'MCP-сервери': 'mcp' };

/** Ключ з назви: лише латиниця, цифри і `-`; інакше hex. */
function slug(source: string): string {
  const key = source.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return key || `p-${Buffer.from(source).toString('hex').slice(0, 16)}`;
}

function groupsOf(app: MemoryReportApp): MemoryGroup[] {
  const seen = new Set<string>();
  return (app.groups ?? []).map((group) => {
    let key = GROUP_KEYS[group.title] ?? slug(group.title);
    while (seen.has(key)) key = `${key}-2`;
    seen.add(key);
    return {
      key,
      title: group.title,
      bytes: group.bytes,
      processes: group.processes,
      cpu: cpuOf(group.cpu),
      largest: group.largest ? { ...group.largest, title: memoryProcessName(group.largest.title) } : null,
      members: (group.members ?? []).map((member) => ({ name: memoryProcessName(member.name), args: memoryProcessName(member.name) === member.name ? member.args : '', folder: member.folder ?? null, bytes: member.bytes, cpu: cpuOf(member.cpu), startedAt: member.startedAt ?? null })),
    };
  });
}

/** Сам MaControl: аппка, сервер і воркер (будь-яка збірка, напр. `MaControl__Dev.app`). */
function isSelf(app: MemoryReportApp): boolean {
  const bundle = app.bundlePath?.split('/').pop() ?? '';
  return bundle.startsWith(MEMORY_SELF_TITLE) || app.title.startsWith(MEMORY_SELF_TITLE);
}

/** Групи двох записів однієї програми: однакова назва — одна група, цифри й процеси разом. */
function mergeGroups(a: MemoryReportGroup[] = [], b: MemoryReportGroup[] = []): MemoryReportGroup[] {
  const byTitle = new Map<string, MemoryReportGroup>();
  for (const group of [...a, ...b]) {
    const prev = byTitle.get(group.title);
    if (!prev) {
      byTitle.set(group.title, { ...group, members: group.members ? [...group.members] : undefined });
      continue;
    }
    const largest = [prev.largest, group.largest].filter((item) => item !== undefined).sort((x, y) => y.bytes - x.bytes)[0];
    const members = prev.members || group.members ? [...(prev.members ?? []), ...(group.members ?? [])].sort((x, y) => y.bytes - x.bytes) : undefined;
    const cpu = sumCpu(prev.cpu, group.cpu);
    byTitle.set(group.title, { title: group.title, bytes: prev.bytes + group.bytes, processes: prev.processes + group.processes, ...(cpu !== undefined ? { cpu } : {}), ...(largest ? { largest } : {}), ...(members ? { members } : {}) });
  }
  return [...byTitle.values()].sort((x, y) => y.bytes - x.bytes);
}

/**
 * Одна назва — один рядок: воркер може прислати ту саму програму двічі (з `.app` і окремим процесом, «Claude Code»).
 * Цифри й групи складаються; шлях до `.app` — від більшого запису, що його має (для «Закрити»).
 */
function mergeByTitle(apps: MemoryReportApp[]): MemoryReportApp[] {
  const byTitle = new Map<string, MemoryReportApp>();
  for (const app of [...apps].sort((a, b) => b.bytes - a.bytes)) {
    const prev = byTitle.get(app.title);
    if (!prev) {
      byTitle.set(app.title, app);
      continue;
    }
    const cpu = sumCpu(prev.cpu, app.cpu);
    byTitle.set(app.title, {
      title: app.title,
      bundlePath: prev.bundlePath ?? app.bundlePath,
      ...((prev.path ?? app.path) !== undefined ? { path: prev.path ?? app.path } : {}),
      bytes: prev.bytes + app.bytes,
      processes: prev.processes + app.processes,
      ...(cpu !== undefined ? { cpu } : {}),
      ...(prev.groups || app.groups ? { groups: mergeGroups(prev.groups, app.groups) } : {}),
    });
  }
  return [...byTitle.values()].sort((a, b) => b.bytes - a.bytes);
}

/** Звіт воркера → замір модуля: тиск у наших словах, ключі програм, «свій» MaControl; програми — усі, що прислав воркер. */
export function memorySampleFromReport(report: MemoryReport, at: Date): MemoryReading {
  const seen = new Set<string>();
  const top: MemoryApp[] = [];
  for (const app of mergeByTitle(report.apps)) {
    let key = appKey(app);
    // Колізія слагів: суфікс — хеш шляху, а не місце в списку, тож ключ не залежить від рангу.
    if (seen.has(key)) key = `${key}-${pathHash(app)}`;
    seen.add(key);
    top.push({ key, title: app.title, bytes: app.bytes, processes: app.processes, cpu: cpuOf(app.cpu), bundlePath: app.bundlePath, path: app.path ?? null, self: isSelf(app), groups: groupsOf(app) });
  }
  const read = <K extends keyof MemoryReport>(key: K) => report.unavailable?.includes(key) ? undefined : report[key];
  const pressure = read('pressure');
  const sampledAt = read('sampledAt');
  return {
    at: sampledAt && Number.isFinite(Date.parse(sampledAt)) ? sampledAt : at.toISOString(),
    pressure: pressure && PRESSURE[pressure],
    totalBytes: read('totalBytes'),
    usedBytes: read('usedBytes'),
    compressedBytes: read('compressedBytes'),
    swapUsedBytes: read('swapUsedBytes'),
    swapTotalBytes: read('swapTotalBytes'),
    cachedBytes: read('cachedBytes'),
    freeBytes: read('freeBytes'),
    wiredBytes: read('wiredBytes'),
    pageouts: read('pageouts'),
    swapouts: read('swapouts'),
    pageSizeBytes: read('pageSizeBytes'),
    availablePercent: read('availablePercent'),
    unavailable: report.unavailable,
    top,
  };
}

export function isCompleteMemorySample(sample: MemoryReading): sample is MemorySample {
  return sample.pressure !== undefined && sample.totalBytes !== undefined && sample.usedBytes !== undefined
    && sample.compressedBytes !== undefined && sample.swapUsedBytes !== undefined && sample.swapTotalBytes !== undefined;
}
