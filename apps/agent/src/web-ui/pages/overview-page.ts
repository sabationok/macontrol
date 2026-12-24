import { CONNECTION_TYPE_DICT, ENTRY_POINT_DICT, ENTRY_POINTS, defineProps, isLinkHref } from '@macontrol/contracts';
import type { EntryPoint, UiItem, UiItemTool, UiMenuItem, UiNode, UiPage, UiPicker, UiPickerGroup, WebConnectionKey } from '@macontrol/contracts';
import type { ConnectionsRegistry } from '../../connections';
import type { EntryLoginSettingsService } from '../../web-auth';
import { entryGear } from './entry-settings-form';
import { WEB_UI_ICON, WEB_UI_MODULE, WEB_UI_PAGE } from '../constants/web-ui';
import type { WebUiAddress } from '../types/web-ui-snapshot.types';

/** Секції головної: за точкою входу; з'єднання «Веб» показує `picker` у його секції. */
const ADDRESS_SECTIONS = [
  {
    id: 'local',
    title: ENTRY_POINT_DICT.local.label,
    ids: ['local', 'lan'],
    // Колишня секція «Збірка» пішла (owner, 2026-12-10): версія тепер біля кожної адреси; підказка про публікацію — тут.
    footer:
      'У локальній мережі сервер відповідає в будь-якій мережі, після входу. Нову збірку публікує scripts/publish-web-local.sh: сервер віддає її одразу; без публікації — збірка з аппки.',
  },
  { id: 'tailnet', title: ENTRY_POINT_DICT.tailnet.label, ids: ['tailnet'] },
  { id: 'web', title: ENTRY_POINT_DICT.web.label, ids: ['web'] },
];

/** Підказка під вибором з'єднань «Веб». */
const PICKER_HINT = 'Кожне з’єднання налаштовується окремо. Вибір тут лише показує його, а не вмикає.';
const PICKER_EMPTY = 'Немає доступних з’єднань для входу з Веб.';

/** Примітка внизу сторінки: що тут є і де налаштовується вхід. */
const OVERVIEW_FOOTER = 'Сторінка лише показує точки входу і куди вони ведуть. Налаштування входу — окремо для кожної точки, шестернею в її рядку.';

/**
 * `webui.view.addresses.<id>` для головної сторінки: статус, адреса для копіювання, версія збірки вебу за цією адресою
 * (`version`; невідома — «—») і примітка з нею. Список і версії дає `WebUiAddressesService`.
 */
export function overviewView(addresses: WebUiAddress[], logins: EntryLoginSettingsService, connections: ConnectionsRegistry): Record<string, unknown> {
  return {
    picker: pickerView(connections),
    login: loginView(logins, connections),
    addresses: Object.fromEntries(
      addresses.map((address) => {
        const version = address.version ?? '—';
        const tools: UiItemTool[] = [];
        if (address.url && isLinkHref(address.url)) tools.push({ id: 'open', label: 'Відкрити', icon: { symbol: 'arrow.up.right.square', tone: 'gray' }, href: address.url });
        return [
          address.id,
          {
            // Адреса — лише для читання: URL іде в copy (кнопка «Копіювати»), на статусі — Працює / Недоступно.
            status: address.up ? { label: 'Працює', tone: 'green' } : { label: address.entry === 'web' ? 'Не налаштовано' : 'Недоступно', tone: 'gray' },
            copy: address.url ? { value: address.url } : null,
            version,
            comment: [address.note, address.url ? `Версія ${version}` : ''].filter(Boolean).join(' · '),
            tools,
          },
        ];
      }),
    ),
  };
}

/**
 * Головна сторінка модуля: точки входу, куди вони ведуть, і яка версія збірки вебу там. Набір рядків і їхні назви
 * сталі, шестірні (форми входу) теж; стан, URL, версія і посилання рядка — з `webui.view.*` (`overviewView`), поточні
 * значення форм — з `webui.view.login`. Провайдери з'єднань мають бути зареєстровані до збирання сторінки: їхніх шестірень інакше немає.
 */
export function buildOverviewPage(addresses: WebUiAddress[], connections: ConnectionsRegistry): UiPage {
  const nodes: UiItem[] = addresses.map((address) => {
    const key = address.id;
    const path = (field: string): `webui.view.${string}` => `${WEB_UI_MODULE}.view.addresses.${key}.${field}`;
    return {
      id: `address.${key}`,
      type: 'item',
      title: address.label,
      icon: { symbol: address.symbol, tone: 'accent' },
      status: { label: 'Недоступно', tone: 'gray' },
      gear: entryGear({ entry: address.entry }, connections, `${WEB_UI_MODULE}.view.addresses.${key}.copy.value`),
      bind: defineProps<UiItem>({ status: path('status'), copy: path('copy'), comment: path('comment'), tools: path('tools') }),
    };
  });
  const nodeOf = (id: string) => nodes.find((node) => node.id === `address.${id}`);
  const connectionsPicker: UiPicker = {
    id: 'connections',
    type: 'picker',
    selected: { group: '', option: '' },
    groups: [],
    actions: pickerActions(connections),
    bind: defineProps<UiPicker>({ selected: `${WEB_UI_MODULE}.view.picker.selected`, groups: `${WEB_UI_MODULE}.view.picker.groups`, hint: `${WEB_UI_MODULE}.view.picker.hint` }),
  };
  return {
    id: WEB_UI_PAGE,
    module: WEB_UI_MODULE,
    title: 'Web UI',
    icon: WEB_UI_ICON,
    group: 'modules',
    // Адреси, сесії й пристрої — справа адміна: через Vercel не віддаємо.
    scope: 'local',
    children: [
      ...ADDRESS_SECTIONS.map((section): UiNode => ({
        id: `addresses.${section.id}`,
        type: 'section',
        title: section.title,
        footer: section.footer,
        children: [
          ...section.ids.map(nodeOf).filter((node): node is UiItem => !!node),
        ],
      })).filter((node) => node.type === 'section' && node.children.length > 0),
      { id: 'connection-types', type: 'section', title: 'З’єднання', children: [connectionsPicker] },
      { id: 'note', type: 'notice', variant: 'info', text: OVERVIEW_FOOTER },
    ],
  };
}

/** Дані `picker` «Веб»: групи — типи, які дає хоча б один провайдер реєстру; варіанти — ці провайдери зі станом. Шестірні — в розмітці. */
function pickerView(connections: ConnectionsRegistry): Record<string, unknown> {
  const groups = connections.types().map((type) => ({
    value: type,
    label: CONNECTION_TYPE_DICT[type].label,
    options: connections.providersOf(type).map((provider) => {
      const status = connections.status(type, provider.id);
      return { value: provider.id, label: provider.label, status: { label: status.label, tone: status.tone }, info: status.info };
    }),
  }));
  const first = groups[0];
  return { groups, selected: { group: first?.value ?? '', option: first?.options[0]?.value ?? '' }, hint: first ? PICKER_HINT : PICKER_EMPTY };
}

/** Шестірні варіантів `picker` за ключем `<type>.<provider>`: форми з'єднань, будуються раз при збиранні сторінки. */
function pickerActions(connections: ConnectionsRegistry): Record<string, UiMenuItem> {
  const actions: Record<string, UiMenuItem> = {};
  for (const type of connections.types()) {
    for (const provider of connections.providersOf(type)) {
      const key = `${type}.${provider.id}` as WebConnectionKey;
      actions[key] = entryGear({ entry: 'web', connection: key }, connections);
    }
  }
  return actions;
}

/**
 * `webui.view.login`: поточні значення входу, що їх читають поля форм у розмітці (`bind`). Гілка `entry.<точка>` і гілка
 * `connection.<type>.<provider>`; значення рядками. Самі форми живуть у розмітці, тут лише дані.
 */
function loginView(logins: EntryLoginSettingsService, connections: ConnectionsRegistry): Record<string, unknown> {
  const valuesOf = (context: { entry: EntryPoint; connection?: WebConnectionKey | null }): Record<string, string> => {
    const current = logins.effective(context);
    return {
      strategy: current.strategy,
      rememberMinutes: String(current.rememberMinutes),
      idleMinutes: String(current.idleMinutes),
      newDevices: current.newDevices,
      approveDevices: current.approveDevices,
    };
  };
  const entry = Object.fromEntries(ENTRY_POINTS.map((point) => [point, valuesOf({ entry: point })]));
  const connection: Record<string, Record<string, Record<string, string>>> = {};
  for (const type of connections.types()) {
    for (const provider of connections.providersOf(type)) {
      (connection[type] ??= {})[provider.id] = valuesOf({ entry: 'web', connection: `${type}.${provider.id}` as WebConnectionKey });
    }
  }
  return { entry, connection };
}
