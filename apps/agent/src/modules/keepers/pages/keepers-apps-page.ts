import type { UiDataSpec, UiPage, UiSection } from '@macontrol/contracts';
import { KEEPERS_APPS_PAGE, KEEPERS_MODULE } from '../constants/keepers';
import { KEEPERS_DATA, keepersDataSource } from '../constants/keepers-data';

/** Вузол бере свою частину джерела `keepers.apps` (`keepersAppsParts`). */
const appsData = (part: string): UiDataSpec => ({ source: keepersDataSource(KEEPERS_DATA.apps), query: { part } });

/** Секція зі заголовком-лічильником і картками з `keepers.view.apps.<секція>`. */
function cardsSection(id: string, title: string, footer: string, empty: string): UiSection {
  return {
    id,
    type: 'section',
    title,
    footer,
    data: appsData(`${id}.title`),
    children: [{ id: `${id}.list`, type: 'items', items: [], empty, data: appsData(`${id}.items`) }],
  };
}

/**
 * Keepers → «Програми»: запити програм тримати Mac без сну (відповісти), хто зараз тримає (зважати чи ні), програми з
 * дозволом (відкликати) і останні запити. Лише структура: записи — з джерела `keepers.apps`.
 */
export function buildKeepersAppsPage(): UiPage {
  return {
    id: KEEPERS_APPS_PAGE,
    module: KEEPERS_MODULE,
    title: 'Програми',
    icon: { symbol: 'macwindow', tone: 'orange' },
    group: 'modules',
    children: [
      cardsSection(
        'requests',
        'Запити',
        'Програма просить MaControl потримати Mac без сну на час своєї роботи. Дозвіл діє, доки ти його не забереш.',
        'Запитів немає',
      ),
      cardsSection(
        'holding',
        'Зараз тримають',
        'Програми, що самі попросили macOS не засинати. Увімкнено — MaControl зважає на програму. Вимкнено — не зважає; з самою програмою і macOS нічого не робить.',
        'Ніхто не тримає',
      ),
      // TODO(worker): тримати Mac для дозволеної програми буде воркер (примітив утримання, нотатка keepers-apps-rules).
      cardsSection('allowed', 'З дозволом', 'Поки MaControl лише записує дозвіл і час: тримати Mac для програми почне воркер MaControl.', 'Дозволів немає'),
      {
        id: 'recent',
        type: 'section',
        title: 'Останні запити',
        children: [{ id: 'recent.list', type: 'list', empty: 'Запитів ще не було', items: [], data: appsData('recent') }],
      },
    ],
  };
}
