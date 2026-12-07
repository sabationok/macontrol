import { defineProps, showUnless, showWhen } from '@macontrol/contracts';
import type { UiItem, UiNode, UiNotice, UiPage, UiProgress, UiRow } from '@macontrol/contracts';
import { MEMORY_MODULE, MEMORY_PAGE } from '../constants/memory';
import type { MemoryApp } from '../types/memory-sample.types';

/**
 * «Памʼять · Огляд»: тиск, зайнято / своп, стиснуто і хто найбільше їсть. Лише структура: цифри з `live.memory.*`
 * (`memoryLive`). Вузол на кожну програму з кнопкою «Закрити…», тож новий набір програм перебудовує сторінку.
 */
export function buildMemoryPage(top: MemoryApp[]): UiPage {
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
        children: top.length > 0 ? top.map(appNode) : [{ id: 'memory-top-empty', type: 'text', text: 'Немає даних' }],
      },
    ],
  };
}

/** Програма зі списку: розмір і тренд з `live.memory.apps.<key>`; «Закрити…» з підтвердженням, крім MaControl. */
function appNode(app: MemoryApp): UiNode {
  const closable = !app.self && app.bundlePath !== null;
  const item: UiItem = {
    id: `memory-app-${app.key}`,
    type: 'item',
    title: app.title,
    bind: defineProps<UiItem>({ status: `live.memory.apps.${app.key}.status`, comment: `live.memory.apps.${app.key}.comment` }),
  };
  if (!closable) return item;
  return {
    ...item,
    actions: [
      {
        id: 'close',
        label: 'Закрити…',
        variant: 'danger',
        action: { module: MEMORY_MODULE, name: 'closeApp', params: { app: app.key } },
        confirm: {
          title: `Закрити ${app.title}?`,
          text: 'Спершу мʼяко, як ⌘Q. Якщо за кілька секунд не закриється — примусово, незбережене пропаде.',
          ok: 'Закрити',
        },
      },
    ],
  };
}
