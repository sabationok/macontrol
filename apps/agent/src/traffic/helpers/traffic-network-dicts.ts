import type { ModuleDictionaries } from '../../modules/types/module-manifest';
import type { UiMenuItem } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { TRAFFIC_MODULE } from '../constants/traffic';

/** Назви довідників мереж у модулі; ID в AppState — `traffic.<назва>`. */
export const NETWORK_DICT = { name: 'networkName' } as const;

/** ID довідника для `dict` вузла: `traffic.<назва>`. */
export function networkDictId(name: (typeof NETWORK_DICT)[keyof typeof NETWORK_DICT]): string {
  return `${TRAFFIC_MODULE}.${name}`;
}

/** ID дій мережі. */
export const NETWORK_ACTION = { rename: 'rename' } as const;

/**
 * Дії сторінки мережі — одні на всі мережі: `id` мережі дає вузол (`dict.params`), він же підставляється в шлях
 * поточної назви для форми.
 */
const NETWORK_NAME_ACTIONS: UiMenuItem[] = [
  menuItem(NETWORK_ACTION.rename, 'Перейменувати', { module: TRAFFIC_MODULE, name: 'renameNetwork' }, {
    form: {
      title: 'Назва мережі',
      submit: 'Зберегти',
      fields: [{ name: 'name', label: 'Назва', kind: 'text', placeholder: 'як Wi-Fi', bind: 'traffic.view.networks.{id}.own' }],
    },
  }),
];

/** Довідник дій для перейменування мережі. */
export function trafficNetworkDicts(): ModuleDictionaries {
  return {
    actions: { [NETWORK_DICT.name]: NETWORK_NAME_ACTIONS },
  };
}
