import type { MacState, UiList } from '@macontrol/contracts';
import { formatHhmm } from '../../../common/format-hhmm';
import type { DataParts } from '../../helpers/data-part';
import type { Keeper } from '../types/keeper.types';
import { keepersSummary } from './keepers-summary';

const KIND_LABEL: Record<Keeper['kind'], string> = { system: 'система', display: 'екран' };

/**
 * `keepers.view.*`: стан Keepers, що міняється під час роботи (хто тримає, статуси сесій). `counted` — ті сторонні,
 * на кого MaControl зважає (без «Заборонити»). Сторінка лише підписана на ці шляхи.
 */
export function keepersLive(mac: MacState | null, counted: Keeper[]): Record<string, unknown> {
  const names = keepersSummary(mac, counted);
  const awake = mac?.active === true;
  const sleeper = mac?.sleepAt ?? null;
  return {
    status: names.length > 0 ? { label: 'Не засне сам', tone: 'green' } : { label: 'Може заснути', tone: 'gray' },
    comment: names.length > 0 ? `Тримають: ${names.join(', ')}` : 'Зараз його ніхто не тримає',
    awake: { label: awake ? (mac?.until ? `до ${formatHhmm(mac.until)}` : 'йде') : 'немає', tone: awake ? 'green' : 'gray' },
    sleeper: { label: sleeper ? `засне о ${formatHhmm(sleeper)}` : 'немає', tone: sleeper ? 'indigo' : 'gray' },
  };
}

/** Джерело `keepers.others`: заголовок з лічильником (`title`) і рядки сторонніх процесів, що тримають Mac (`items`). */
export function keepersOthersParts(keepers: Keeper[]): DataParts {
  return {
    title: () => ({ title: `Інші процеси · ${keepers.length}` }),
    items: () => ({
      items: keepers.map<UiList['items'][number]>((keeper) => ({
        id: keeper.id,
        label: keeper.process,
        value: KIND_LABEL[keeper.kind],
        hint: `з ${sinceLabel(keeper.since)} · ${keeper.reason} · pid ${keeper.pid}`,
      })),
    }),
  };
}

/** «17:22», а якщо тримає не з сьогодні — «24.11 17:22». */
function sinceLabel(since: string): string {
  const date = new Date(since);
  const time = formatHhmm(since) ?? '';
  if (date.toDateString() === new Date().toDateString()) return time;
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')} ${time}`;
}
