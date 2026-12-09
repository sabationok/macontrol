import { defineProps, showUnless, showWhen } from '@macontrol/contracts';
import type { LiveValue, UiDonut, UiItemEntry, UiItems, UiNode, UiNotice, UiPage, UiProgress, UiRow } from '@macontrol/contracts';
import { MEMORY_MODULE, MEMORY_PAGE, memoryAppPage } from '../constants/memory';
import type { MemoryApp } from '../types/memory-sample.types';
import type { MemoryClosePolicy } from '../types/memory-view.types';

/**
 * «Памʼять · Огляд»: тиск, зайнято / своп, стиснуто і хто найбільше їсть. Лише структура: цифри з `live.memory.*`
 * (`memoryLive`), програми — картки з `live.memory.top` (`memoryTopLive`).
 */
export function buildMemoryPage(): UiPage {
  return {
    id: MEMORY_PAGE,
    module: MEMORY_MODULE,
    title: 'Огляд',
    icon: { symbol: 'memorychip', tone: 'yellow' },
    group: 'modules',
    children: [
      {
        id: 'memory-pressure',
        type: 'notice',
        variant: 'warn',
        text: '',
        show: showUnless('live.memory.pressure', 'normal', 'none'),
        bind: defineProps<UiNotice>({ variant: 'live.memory.noticeVariant', icon: 'live.memory.noticeIcon', title: 'live.memory.noticeTitle', text: 'live.memory.noticeText' }),
      },
      {
        id: 'memory-now',
        type: 'section',
        title: 'Зараз',
        children: [
          {
            id: 'memory-no-data',
            type: 'row',
            label: 'Немає даних',
            hint: 'Сервер ще не отримав заміру памʼяті',
            show: showWhen('live.memory.pressure', 'none'),
          },
          {
            id: 'memory-used',
            type: 'progress',
            label: 'Зайнято',
            icon: { symbol: 'memorychip', tone: 'yellow' },
            value: 0,
            max: 1,
            tone: 'green',
            warnAt: 0.75,
            alertAt: 0.9,
            show: showUnless('live.memory.pressure', 'none'),
            bind: defineProps<UiProgress>({ value: 'live.memory.usedValue', max: 'live.memory.usedMax', valueLabel: 'live.memory.usedLabel' }),
          },
          {
            id: 'memory-swap',
            type: 'progress',
            label: 'Своп на диску',
            icon: { symbol: 'internaldrive', tone: 'orange' },
            hint: 'macOS скидає на диск те, що не влазить у памʼять',
            value: 0,
            max: 1,
            tone: 'green',
            warnAt: 0.7,
            alertAt: 0.85,
            show: showUnless('live.memory.pressure', 'none'),
            bind: defineProps<UiProgress>({ value: 'live.memory.swapValue', max: 'live.memory.swapMax', valueLabel: 'live.memory.swapLabel' }),
          },
          {
            id: 'memory-compressed',
            type: 'row',
            label: 'Стиснуто',
            show: showUnless('live.memory.pressure', 'none'),
            bind: defineProps<UiRow>({ value: 'live.memory.compressed' }),
          },
        ],
      },
      {
        id: 'memory-top',
        type: 'section',
        title: 'Найбільше їдять',
        footer: 'Програма рахується разом зі своїми процесами. Самого MaControl закрити не можна.',
        children: topNodes(),
      },
    ],
  };
}

/**
 * Web: «Список | Коло», картка й шматок кола відкривають сторінку програми. Mac поки малює простий список без
 * переходів (scope mac), доки аппка не вміє коло й детальні сторінки.
 */
function topNodes(): UiNode[] {
  return [
    {
      id: 'memory-top-view',
      type: 'tabs',
      scope: 'web',
      tabs: [
        { id: 'list', label: 'Список', children: [topItems('web')] },
        {
          id: 'donut',
          label: 'Коло',
          children: [
            {
              id: 'memory-top-donut',
              type: 'donut',
              slices: [],
              bind: defineProps<UiDonut>({ slices: 'live.memory.donut.slices', total: 'live.memory.donut.total', center: 'live.memory.donut.center', caption: 'live.memory.donut.caption', restValueLabel: 'live.memory.donut.free' }),
              restLabel: 'Вільно',
            },
          ],
        },
      ],
    },
    topItems('mac'),
  ];
}

function topItems(scope: 'web' | 'mac'): UiItems {
  return {
    id: scope === 'web' ? 'memory-top-list' : 'memory-app-list',
    type: 'items',
    ...(scope === 'mac' ? { scope } : {}),
    items: [],
    empty: 'Немає даних',
    missing: { text: 'Ще немає заміру памʼяті: воркер пришле його за кілька секунд' },
    ...(scope === 'web' ? { sort: { by: 'data.bytes', order: 'desc' as const }, search: { by: ['title'], placeholder: 'Програма' } } : {}),
    bind: defineProps<UiItems>({ items: `live.memory.top.${scope}` }),
  };
}

/**
 * `live.memory.top`: картки програм для web (з переходом на сторінку програми, якщо вона є) і для Mac (без переходів).
 * `badges` — розмір і тренд програми з `live.memory.apps`, `openable` — чи є сторінка програми.
 */
export function memoryTopLive(top: MemoryApp[], badges: (key: string) => AppBadge, openable: (key: string) => boolean, close: MemoryClosePolicy): Record<string, LiveValue> {
  return {
    web: top.map((app) => appEntry(app, 'web', badges(app.key), openable(app.key), close)),
    mac: top.map((app) => appEntry(app, 'mac', badges(app.key), false, close)),
  };
}

/** Розмір і тренд програми на картці. */
type AppBadge = Pick<UiItemEntry, 'status' | 'comment'>;

/** Програма зі списку: розмір і тренд; «Закрити…» з підтвердженням, крім MaControl. */
function appEntry(app: MemoryApp, scope: 'web' | 'mac', badge: AppBadge, open: boolean, close: MemoryClosePolicy): UiItemEntry {
  const closable = !app.self && app.bundlePath !== null;
  return {
    id: scope === 'web' ? `memory-top-${app.key}` : `memory-app-${app.key}`,
    title: app.title,
    // Лише розмір і тренд: решта живих даних програми належить її сторінці, не картці.
    ...(badge.status ? { status: badge.status } : {}),
    ...(badge.comment ? { comment: badge.comment } : {}),
    // Сирий розмір для порядку списку на клієнті; закриття — очікування на всій картці.
    ...(scope === 'web' ? { data: { bytes: app.bytes }, pending: 'row' as const } : {}),
    ...(open ? { open: memoryAppPage(app.key) } : {}),
    ...(closable
      ? {
          actions: [
            {
              id: 'close',
              label: 'Закрити…',
              variant: 'danger',
              action: { module: MEMORY_MODULE, name: 'closeApp', params: { app: app.key } },
              confirm: {
                title: `Закрити ${app.title}?`,
                text: closeText(close),
                ok: 'Закрити',
              },
            },
          ],
        }
      : {}),
  };
}

/** Текст підтвердження «Закрити…» за налаштуваннями `close.*`. */
function closeText({ waitSeconds, force }: MemoryClosePolicy): string {
  return force
    ? `Спершу мʼяко, як ⌘Q. Якщо за ${waitSeconds} с не закриється — примусово, незбережене пропаде.`
    : `Мʼяко, як ⌘Q: програма може спитати про незбережене. Чекаємо ${waitSeconds} с.`;
}
