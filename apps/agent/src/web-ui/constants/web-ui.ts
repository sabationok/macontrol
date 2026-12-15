import { pageId } from '@macontrol/contracts';
/** id модуля «Web UI»: простір його дій, ключ налаштувань і стейту (сторінки — під `WEB_UI_PAGE`). */
export const WEB_UI_MODULE = 'webui';
/** Корінь id сторінок модуля: `web-ui` (id модуля `webui` лишається ключем налаштувань і стейту). */
export const WEB_UI_PAGE = 'web-ui';
export const WEB_UI_DEVICES_PAGE = pageId(WEB_UI_PAGE, 'devices');
export const WEB_UI_LOGIN_PAGE = pageId(WEB_UI_PAGE, 'login');
export const WEB_UI_NETWORKS_PAGE = pageId(WEB_UI_PAGE, 'networks');

export const WEB_UI_ICON = { symbol: 'globe', tone: 'indigo' } as const;

/** Підпис під дією, яку можна зробити лише за самим Mac. */
export const MAC_ONLY_HINT = 'Змінити можна лише в аппці на Mac.';
