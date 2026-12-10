import { defineProps } from '@macontrol/contracts';
import type { UiChart, UiDonut, UiList, UiPage, UiPageInfo, UiRow, UiSection } from '@macontrol/contracts';
import { MEMORY_APP_PAGE, MEMORY_APP_PARAMS, MEMORY_MODULE, MEMORY_PAGE } from '../constants/memory';

/** Довідник дій сторінки програми в модулі (`dicts()`): `app.<key>` — «Закрити…» з назвою, якщо програму можна закрити. */
export const MEMORY_APP_DICT = (key: string) => `app.${key}`;

/** Шлях живого значення програми з роуту: `live.memory.apps.{key}.<поле>`. */
const live = (field: string) => `live.memory.apps.{key}.${field}` as const;

/**
 * Шаблон сторінки програми з «Найбільше їдять» (`memory-app/<key>`): разом, найбільший процес і процеси групами —
 * списком або колом. Один на всі програми, збирається раз: назва, цифри, групи, підпис і «Закрити…» — зі стейту за
 * ключем з роуту (`live.memory.apps.<key>.*`, довідник `memory.app.<key>`), тож програма, що зʼявилась після старту,
 * теж має сторінку. Детальна: не в меню й не у вкладках, крихти після «Огляду». Лише web, поки Mac-аппка не вміє.
 */
export function buildMemoryAppPage(): UiPage {
  const id = MEMORY_APP_PAGE;
  return {
    id,
    module: MEMORY_MODULE,
    title: 'Програма',
    icon: { symbol: 'memorychip', tone: 'yellow' },
    group: 'modules',
    parent: MEMORY_PAGE,
    detail: true,
    scope: 'web',
    params: [...MEMORY_APP_PARAMS],
    bind: defineProps<UiPageInfo>({ title: live('title') }),
    children: [
      {
        id: `${id}-now`,
        type: 'section',
        title: 'Зараз',
        kind: 'summary',
        actions: [],
        dict: { actions: `${MEMORY_MODULE}.${MEMORY_APP_DICT('{key}')}` },
        children: [
          { id: `${id}-total`, type: 'row', label: 'Займає', unit: 'ГБ', bind: defineProps<UiRow>({ value: live('tile.bytes') }) },
          { id: `${id}-processes`, type: 'row', label: 'Процеси', bind: defineProps<UiRow>({ value: live('tile.processes') }) },
          { id: `${id}-uptime`, type: 'row', label: 'Працює', unit: 'год', bind: defineProps<UiRow>({ value: live('tile.uptime') }) },
        ],
      },
      {
        id: `${id}-stats`,
        type: 'chart',
        title: 'Статистика',
        unit: 'minute',
        points: [],
        format: 'number',
        tone: 'yellow',
        bind: defineProps<UiChart>({ periods: live('stats') }),
      },
      {
        id: `${id}-groups`,
        type: 'section',
        title: 'Процеси',
        footer: 'Процеси з однією назвою — разом.',
        bind: defineProps<UiSection>({ footer: live('footer') }),
        children: [
          {
            id: `${id}-view`,
            type: 'tabs',
            tabs: [
              {
                id: 'list',
                label: 'Список',
                children: [{ id: `${id}-list`, type: 'list', items: [], empty: 'Воркер ще не прислав процеси', bind: defineProps<UiList>({ items: live('groups') }) }],
              },
              {
                id: 'donut',
                label: 'Коло',
                children: [
                  {
                    id: `${id}-donut`,
                    type: 'donut',
                    slices: [],
                    bind: defineProps<UiDonut>({ slices: live('slices'), center: live('total'), caption: live('totalHint') }),
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}
