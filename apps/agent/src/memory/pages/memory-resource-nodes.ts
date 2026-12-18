import { showUnless, showWhen } from '@macontrol/contracts';
import type { UiChart, UiDataSpec, UiNode, UiProgress } from '@macontrol/contracts';
import { MEMORY_CPU_ALERT_PERCENT, MEMORY_CPU_HIGH_PERCENT, memoryDataSource, memoryResourceRoute, type MemoryResourceKind } from '../constants/memory';

/** Дані частини огляду: одне джерело, частину обирає запит. */
export const overview = (part: string): UiDataSpec => ({ source: memoryDataSource('overview'), query: { part } });

interface MemoryResourceSpec {
  /** Назва ресурсу: смужка, заголовок сторінки і графіка. */
  title: string;
  icon: { symbol: string; tone: 'accent' | 'yellow' | 'orange' };
  /** Id смужки на сторінці й частина джерела з її значенням. */
  row: { id: string; part: string };
  warnAt: number;
  alertAt: number;
  max: number;
  hint?: string;
  show: UiProgress['show'];
  chart: { part: string; format: UiChart['format']; tone: 'accent' | 'yellow' | 'orange' };
}

/** Що різниться між ресурсами; решту (вигляд смужки, графік, кнопка) однакову для всіх будують ті самі фабрики нижче. */
export const MEMORY_RESOURCE: Record<MemoryResourceKind, MemoryResourceSpec> = {
  cpu: {
    title: 'Процесор',
    icon: { symbol: 'cpu', tone: 'accent' },
    row: { id: 'cpu', part: 'cpu' },
    warnAt: MEMORY_CPU_HIGH_PERCENT,
    alertAt: MEMORY_CPU_ALERT_PERCENT,
    max: 100,
    // Процесор не залежить від тиску памʼяті: рядок видно, поки є звіт процесора; без нього рядка немає (не прочерк).
    show: showWhen('memory.live.cpu', 'yes'),
    chart: { part: 'cpu.stats', format: 'percent', tone: 'accent' },
  },
  memory: {
    title: 'Памʼять',
    icon: { symbol: 'memorychip', tone: 'yellow' },
    row: { id: 'used', part: 'used' },
    warnAt: 0.75,
    alertAt: 0.9,
    max: 1,
    show: showUnless('memory.live.pressure', 'none'),
    chart: { part: 'total.stats', format: 'number', tone: 'yellow' },
  },
  swap: {
    title: 'Своп',
    icon: { symbol: 'internaldrive', tone: 'orange' },
    row: { id: 'swap', part: 'swap' },
    warnAt: 0.7,
    alertAt: 0.85,
    max: 1,
    hint: 'macOS скидає на диск те, що не влазить у памʼять',
    show: showUnless('memory.live.pressure', 'none'),
    chart: { part: 'swap.stats', format: 'number', tone: 'orange' },
  },
};

/** Смужка ресурсу: однакова на огляді (з `expand`) і на сторінці ресурсу (без нього). */
export function memoryResourceRow(kind: MemoryResourceKind, expand?: UiProgress['expand']): UiProgress {
  const spec = MEMORY_RESOURCE[kind];
  return {
    id: spec.row.id,
    type: 'progress',
    label: spec.title,
    icon: spec.icon,
    // Пояснення видно лише в розгорнутому акордеоні (на огляді); на сторінці ресурсу — під смужкою.
    ...(spec.hint && !expand ? { hint: spec.hint } : {}),
    value: 0,
    max: spec.max,
    tone: 'green',
    warnAt: spec.warnAt,
    alertAt: spec.alertAt,
    show: spec.show,
    data: overview(spec.row.part),
    ...(expand ? { expand } : {}),
  };
}

/** Графік ресурсу за періоди (година · день · тиждень, перемикає сам графік). */
export function memoryResourceChart(kind: MemoryResourceKind): UiChart {
  const spec = MEMORY_RESOURCE[kind];
  return { id: `${kind}.stats`, type: 'chart', title: spec.title, unit: 'minute', points: [], format: spec.chart.format, tone: spec.chart.tone, data: overview(spec.chart.part) };
}

/** Тіло смужки-акордеона на огляді: графік і «Деталі» праворуч, що відкриває сторінку ресурсу. */
export function memoryResourceExpand(kind: MemoryResourceKind): NonNullable<UiProgress['expand']> {
  const spec = MEMORY_RESOURCE[kind];
  const children: UiNode[] = [
    ...(spec.hint ? [{ id: `${kind}.hint`, type: 'text' as const, text: spec.hint, tone: 'gray' as const }] : []),
    memoryResourceChart(kind),
    { id: `${kind}.details`, type: 'buttons', buttons: [{ id: 'details', label: 'Деталі', variant: 'plain', open: memoryResourceRoute(kind) }] },
  ];
  return { children };
}
