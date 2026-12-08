import type { MemoryReport, MemoryReportApp, MemoryReportPressure } from '@macontrol/contracts';
import { memoryProcessName } from './memory-group-live';
import { MEMORY_SELF_TITLE, MEMORY_TOP_COUNT } from '../constants/memory';
import type { MemoryApp, MemoryGroup, MemoryPressure, MemorySample } from '../types/memory-sample.types';

const PRESSURE: Record<MemoryReportPressure, MemoryPressure> = { normal: 'normal', warning: 'yellow', critical: 'red' };

/** Ключ програми для id вузла і дії «Закрити»: з назви, лише латиниця, цифри і `-`. */
function appKey(app: MemoryReportApp): string {
  const source = app.bundlePath?.split('/').pop()?.replace(/\.app$/, '') ?? app.title;
  const key = source.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return key || `p-${Buffer.from(source).toString('hex').slice(0, 16)}`;
}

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
      largest: group.largest ? { ...group.largest, title: memoryProcessName(group.largest.title) } : null,
      members: (group.members ?? []).map((member) => ({ name: memoryProcessName(member.name), args: memoryProcessName(member.name) === member.name ? member.args : '', folder: member.folder ?? null, bytes: member.bytes, startedAt: member.startedAt ?? null })),
    };
  });
}

/** Сам MaControl: аппка, сервер і воркер (будь-яка збірка, напр. `MaControl__Dev.app`). */
function isSelf(app: MemoryReportApp): boolean {
  const bundle = app.bundlePath?.split('/').pop() ?? '';
  return bundle.startsWith(MEMORY_SELF_TITLE) || app.title.startsWith(MEMORY_SELF_TITLE);
}

/** Звіт воркера → замір модуля: тиск у наших словах, ключі програм, «свій» MaControl, верх списку. */
export function memorySampleFromReport(report: MemoryReport, at: Date): MemorySample {
  const seen = new Set<string>();
  const top: MemoryApp[] = [];
  for (const app of [...report.apps].sort((a, b) => b.bytes - a.bytes)) {
    let key = appKey(app);
    while (seen.has(key)) key = `${key}-2`;
    seen.add(key);
    top.push({ key, title: app.title, bytes: app.bytes, processes: app.processes, bundlePath: app.bundlePath, self: isSelf(app), groups: groupsOf(app) });
    if (top.length === MEMORY_TOP_COUNT) break;
  }
  return {
    at: at.toISOString(),
    pressure: PRESSURE[report.pressure] ?? 'normal',
    totalBytes: report.totalBytes,
    usedBytes: report.usedBytes,
    compressedBytes: report.compressedBytes,
    swapUsedBytes: report.swapUsedBytes,
    swapTotalBytes: report.swapTotalBytes,
    top,
  };
}
