import { defineProps, pageId } from '@macontrol/contracts';
import { WEBHOOXY_LABEL } from '../../connections';
import type { UiItem, UiJson, UiMasterDetail, UiNode, UiPage } from '@macontrol/contracts';
import { DEBUG_MODULE } from '../constants/debug';
import { DEBUG_DATA, debugDataSource, type DebugDataName } from '../constants/debug-data';

const ICON = { symbol: 'ladybug', tone: 'orange' } as const;
const view = (key: string): `debug.view.${string}` => `${DEBUG_MODULE}.view.${key}`;

/** Ідентифікатори сторінок Debug: перша — пункт меню модуля, решта — його дочірні. */
export const DEBUG_PAGES = { events: pageId(DEBUG_MODULE, 'events'), state: pageId(DEBUG_MODULE, 'state'), pages: pageId(DEBUG_MODULE, 'pages') } as const;

const page = (id: string, title: string, children: UiNode[], tab?: string): UiPage => ({
  id, module: DEBUG_MODULE, title, icon: ICON, group: 'debug', children, ...(tab ? { tab } : {}),
});

const CLIENT_OPTIONS = [
  { value: '', label: 'Усі' },
  { value: 'web', label: 'Web UI' },
  { value: 'mac', label: 'Mac' },
  { value: 'bot', label: 'Бот' },
  { value: 'worker', label: 'Воркер' },
];
const CHANNEL_OPTIONS = [
  { value: '', label: 'Усі' },
  { value: 'http', label: 'HTTP' },
  { value: 'sse', label: 'Потік' },
  { value: 'socket', label: 'Сокет' },
  { value: 'ipc', label: 'stdin / stdout' },
  { value: 'bot', label: 'Bot API' },
  { value: 'webhooxy', label: WEBHOOXY_LABEL },
];
const KIND_OPTIONS = [
  { value: '', label: 'Усі' },
  ...['request', 'response', 'state.full', 'state.patch', 'layout.page', 'layout.patch', 'layout.stale', 'action', 'message', 'error', 'client'].map((kind) => ({
    value: kind,
    label: kind,
  })),
];

/** Записи журналу: список зліва, JSON вибраного справа. Mac бачить усі, локальний веб — без трафіку Mac-аппки. */
function recordsNode(id: string, scope: 'web' | 'mac', name: DebugDataName): UiMasterDetail {
  return {
    type: 'masterDetail',
    id,
    scope,
    items: [],
    filters: [
      { key: 'client', label: 'Клієнт', options: CLIENT_OPTIONS },
      { key: 'channel', label: 'Канал', options: CHANNEL_OPTIONS },
      { key: 'kind', label: 'Вид', options: KIND_OPTIONS },
    ],
    labels: { pause: 'Пауза', resume: 'Далі', clear: 'Очистити' },
    empty: 'Записів немає. Увімкніть запис вище.',
    detailEmpty: 'Виберіть запис ліворуч',
    data: { source: debugDataSource(name) },
  };
}

const json = (id: string, rest: Omit<UiJson, 'type' | 'id'>): UiJson => ({ type: 'json', id, ...rest });

/**
 * Сторінки Debug. Збираються раз; що записується і самі записи — у `debug.live`, `debug.view.session` і джерелах `debug.records.*`, `debug.audiences.*`. Перемикач запису — дія власника
 * (Mac або локальний Web UI); TODO: Debug switch in general settings (owner, later).
 */
export function buildDebugPages(): UiPage[] {
  const recording: UiItem = {
    type: 'item',
    id: 'recording',
    title: 'Запис',
    comment: 'Сервер пише, що отримав і надіслав кожному клієнту. Записи живуть 7 днів.',
    bind: defineProps<UiItem>({ status: view('session.status'), actions: view('session.actions') }),
  };
  return [
    page(DEBUG_PAGES.events, 'Події', [
      { type: 'section', id: 'control', children: [recording] },
      {
        type: 'section',
        id: 'records',
        children: [recordsNode('records.web', 'web', DEBUG_DATA.recordsLocal), recordsNode('records.mac', 'mac', DEBUG_DATA.recordsMac)],
      },
    ], 'Огляд'),
    page(DEBUG_PAGES.state, 'Стейт', [
      {
        type: 'tabs',
        id: 'clients',
        scope: 'mac',
        tabs: [
          { id: 'self', label: 'Цей клієнт', children: [json('self.mac', { source: 'state' })] },
          { id: 'local', label: 'Web UI', children: [json('local', { empty: 'Зʼявиться, поки йде запис', data: { source: debugDataSource(DEBUG_DATA.audiencesLocal) } })] },
          { id: 'all', label: 'Vercel', children: [json('all', { empty: 'Зʼявиться, поки йде запис', data: { source: debugDataSource(DEBUG_DATA.audiencesAll) } })] },
        ],
      },
      // Дані інших аудиторій доступні лише на Mac.
      json('self.web', { scope: 'web', source: 'state' }),
    ]),
    // Один переглядач: увесь зміст (навігація і сторінки з усіма вузлами). Вид і рівень показу — окремі перемикачі
    // клієнта; `#index` у адресі відкриває вид «Індекс» (docs/sidebar-order-spec.md, «Superseded 2026-12-16 18:06»).
    page(DEBUG_PAGES.pages, 'Сторінки', [
      json('content', {
        source: 'app',
        empty: 'Сторінок ще немає',
        views: {
          items: [
            { id: 'tree', label: 'Дерево' },
            { id: 'index', label: 'Індекс' },
            { id: 'text', label: 'Текст' },
          ],
          start: 'tree',
        },
        levels: {
          items: [
            { id: 'loaded', label: 'Завантажене' },
            { id: 'full', label: 'Усе з сервера' },
          ],
          start: 'loaded',
          progress: 'Завантажено {done} з {total}',
        },
      }),
    ]),
  ];
}
