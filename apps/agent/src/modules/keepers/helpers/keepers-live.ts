import type { LiveValue, MacState, UiList } from '@macontrol/contracts';
import { formatHhmm } from '../../../common/format-hhmm';
import type { Keeper } from '../types/keeper.types';
import { keepersSummary } from './keepers-summary';

const KIND_LABEL: Record<Keeper['kind'], string> = { system: 'система', display: 'екран' };

/**
 * `live.keepers.*`: усе, що на сторінці «Keepers» міняється під час роботи (хто тримає, статуси сесій, список
 * сторонніх). `keepers` — усі сторонні для списку, `counted` — ті, на кого MaControl зважає (без «Заборонити»).
 * Сторінка лише підписана на ці шляхи, тож новий процес у списку не перебудовує її.
 */
export function keepersLive(mac: MacState | null, keepers: Keeper[], counted: Keeper[]): Record<string, LiveValue> {
  const names = keepersSummary(mac, counted);
  const awake = mac?.active === true;
  const sleeper = mac?.sleepAt ?? null;
  const items: UiList['items'] = keepers.map((keeper) => ({
    id: keeper.id,
    label: keeper.process,
    value: KIND_LABEL[keeper.kind],
    hint: `з ${sinceLabel(keeper.since)} · ${keeper.reason} · pid ${keeper.pid}`,
  }));
  return {
    status: names.length > 0 ? { label: 'Не засне сам', tone: 'green' } : { label: 'Може заснути', tone: 'gray' },
    comment: names.length > 0 ? `Тримають: ${names.join(', ')}` : 'Зараз його ніхто не тримає',
    awake: { label: awake ? (mac?.until ? `до ${formatHhmm(mac.until)}` : 'йде') : 'немає', tone: awake ? 'green' : 'gray' },
    sleeper: { label: sleeper ? `засне о ${formatHhmm(sleeper)}` : 'немає', tone: sleeper ? 'indigo' : 'gray' },
    othersTitle: `Інші процеси · ${keepers.length}`,
    items,
  };
}

/** «17:22», а якщо тримає не з сьогодні — «24.11 17:22». */
function sinceLabel(since: string): string {
  const date = new Date(since);
  const time = formatHhmm(since) ?? '';
  if (date.toDateString() === new Date().toDateString()) return time;
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')} ${time}`;
}
