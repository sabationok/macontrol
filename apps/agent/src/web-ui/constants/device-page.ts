import { WEB_UI_DEVICES_PAGE } from './web-ui';
import { pageId, pageRoute } from '@macontrol/contracts';

/** Шаблон сторінки одного пристрою (`web-ui.devices.device/<id>`): параметр роуту `id`, значення — у `webui.view.device.<id>`. */
export const DEVICE_PAGE = pageId(WEB_UI_DEVICES_PAGE, 'device');
export const DEVICE_PARAMS = ['id'] as const;
/** Адреса сторінки пристрою. */
export const deviceRoute = (id: number) => pageRoute(DEVICE_PAGE, DEVICE_PARAMS, { id });
