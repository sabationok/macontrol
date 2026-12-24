import { WEB_UI_PAIR_PAGE } from '@macontrol/contracts';
import type { UiPage } from '@macontrol/contracts';
import { WEB_UI_DEVICES_PAGE, WEB_UI_MODULE } from '../constants/web-ui';

/**
 * «Сполучити новий» у Web UI: сервер дає лише назву і місце під «Пристроями», вміст малює клієнт (посилання своє для
 * точки входу браузера, права — за налаштуванням «Хто дозволяє»). На Mac своя секція з QR на сторінці «Пристрої».
 */
export function buildPairPage(): UiPage {
  return {
    id: WEB_UI_PAIR_PAGE,
    module: WEB_UI_MODULE,
    title: 'Сполучити новий',
    icon: { symbol: 'qrcode', tone: 'gray' },
    group: 'modules',
    scope: 'local',
    parent: WEB_UI_DEVICES_PAGE,
    detail: true,
    children: [],
  };
}
