import type { AppDicts, UiMenuItem } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { NETWORK_COST_OPTIONS, NETWORK_KIND_OPTIONS } from '../../networks';
import { MAC_ONLY_HINT } from '../../web-ui/constants/web-ui';
import { webUiAction } from '../../web-ui/helpers/web-ui-action';
import { TRAFFIC_MODULE } from '../constants/traffic';

/** Назви довідників мереж у модулі; ID в AppState — `traffic.<назва>`. */
export const NETWORK_DICT = { kind: 'networkKind', cost: 'networkCost', name: 'networkName', trust: 'networkTrust' } as const;

/** ID довідника для `dict` вузла: `traffic.<назва>`. */
export function networkDictId(name: (typeof NETWORK_DICT)[keyof typeof NETWORK_DICT]): string {
  return `${TRAFFIC_MODULE}.${name}`;
}

/** ID дій мережі; яка з дій довіри доступна зараз — `live.traffic.network<id>Trust`. */
export const NETWORK_ACTION = { rename: 'rename', trust: 'trust', untrust: 'untrust' } as const;

/**
 * Дії сторінки мережі — одні на всі мережі: `id` мережі дає вузол (`dict.params`), він же підставляється в шлях
 * поточної назви для форми. Довіру дає і забирає лише аппка на Mac (сервер перевіряє джерело).
 */
const NETWORK_NAME_ACTIONS: UiMenuItem[] = [
  menuItem(NETWORK_ACTION.rename, 'Перейменувати', { module: TRAFFIC_MODULE, name: 'renameNetwork' }, {
    form: {
      title: 'Назва мережі',
      submit: 'Зберегти',
      fields: [{ name: 'name', label: 'Назва', kind: 'text', placeholder: 'як Wi-Fi', bind: 'live.traffic.network{id}Own' }],
    },
  }),
];

const NETWORK_TRUST_ACTIONS: UiMenuItem[] = [
  menuItem(NETWORK_ACTION.trust, 'Довірити', webUiAction('addNetwork', {}), { variant: 'accent', scope: 'mac', hint: MAC_ONLY_HINT }),
  menuItem(NETWORK_ACTION.untrust, 'Не довіряти', webUiAction('removeNetwork', {}), {
    variant: 'danger',
    scope: 'mac',
    hint: MAC_ONLY_HINT,
    confirm: { title: 'Не довіряти мережі?', text: 'У ній сервер відповідатиме лише цьому Mac.', ok: 'Не довіряти' },
  }),
];

/** Довідники модуля «Трафік»: види мережі, рівні вартості, дії мережі. Статичні: від даних не залежать. */
export function trafficNetworkDicts(): Partial<AppDicts> {
  return {
    options: { [NETWORK_DICT.kind]: NETWORK_KIND_OPTIONS, [NETWORK_DICT.cost]: NETWORK_COST_OPTIONS },
    actions: { [NETWORK_DICT.name]: NETWORK_NAME_ACTIONS, [NETWORK_DICT.trust]: NETWORK_TRUST_ACTIONS },
  };
}
