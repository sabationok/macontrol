import { defineProps } from '@macontrol/contracts';
import type { StatePath, UiItem, UiItems, UiPage, UiPageInfo, UiRow } from '@macontrol/contracts';
import { WEB_UI_DEVICES_PAGE, WEB_UI_MODULE } from '../constants/web-ui';
import { DEVICE_PAGE, DEVICE_PARAMS } from '../constants/device-page';

/** Шлях значення пристрою з роуту: `webui.view.device.{id}.<поле>`. */
const view = (field: string): StatePath => `${WEB_UI_MODULE}.view.device.{id}.${field}`;
/** Довідник дій пристрою з роуту: `webui.device.{id}.<поле>` (назва, сесія, відкликання). */
const dict = (field: string) => `${WEB_UI_MODULE}.device.{id}.${field}`;

/**
 * Сторінка одного пристрою (Web UI · Пристрої → пристрій). Шаблон один на всі пристрої, збирається раз на старті:
 * `{id}` з роуту підставляється в шляхи `bind` і в `dict`. Значення — з `webui.view.device`, дії — з `webui.device`.
 * Розділи: «Пристрій», «Доступ» (спільний перемикач зі списку, Mac), «Сесія» (перевизначення входу), «Відкликати».
 */
export function buildDevicePage(): UiPage {
  return {
    id: DEVICE_PAGE,
    module: WEB_UI_MODULE,
    title: 'Пристрій',
    icon: { symbol: 'laptopcomputer.and.iphone', tone: 'gray' },
    group: 'modules',
    scope: 'local',
    parent: WEB_UI_DEVICES_PAGE,
    detail: true,
    params: [...DEVICE_PARAMS],
    bind: defineProps<UiPageInfo>({ title: view('title') }),
    children: [
      {
        id: 'device',
        type: 'section',
        title: 'Пристрій',
        children: [
          { id: 'device.name', type: 'item', title: 'Назва', actions: [], dict: { actions: dict('name') }, bind: defineProps<UiItem>({ comment: view('name') }) },
          { id: 'device.path', type: 'row', label: 'Шлях', bind: defineProps<UiRow>({ value: view('path') }) },
          { id: 'device.profile', type: 'row', label: 'Профіль Telegram', bind: defineProps<UiRow>({ value: view('profile') }) },
          { id: 'device.paired', type: 'row', label: 'Сполучено', bind: defineProps<UiRow>({ value: view('paired') }) },
          { id: 'device.seen', type: 'row', label: 'Був', bind: defineProps<UiRow>({ value: view('seen') }) },
        ],
      },
      {
        id: 'access',
        type: 'section',
        title: 'Доступ',
        children: [{ id: 'access.list', type: 'items', items: [], empty: 'Пристрій не знайдено', bind: defineProps<UiItems>({ items: view('access') }) }],
      },
      {
        id: 'session',
        type: 'section',
        title: 'Сесія',
        footer: 'Значення перекривають налаштування входу для цього пристрою. Сірим — типове.',
        children: [
          { id: 'session.idle', type: 'item', title: 'Вихід після бездіяльності', actions: [], dict: { actions: dict('idle') }, bind: defineProps<UiItem>({ comment: view('session.idleComment') }) },
          { id: 'session.remember', type: 'item', title: 'Пам’ятати вхід', actions: [], dict: { actions: dict('remember') }, bind: defineProps<UiItem>({ comment: view('session.rememberComment') }) },
        ],
      },
      {
        id: 'revoke',
        type: 'section',
        children: [{ id: 'revoke.item', type: 'item', title: 'Сполучення', actions: [], dict: { actions: dict('revoke') } }],
      },
    ],
  };
}
