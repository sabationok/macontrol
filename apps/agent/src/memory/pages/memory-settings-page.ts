import type { UiPage } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../modules/types/module-manifest';
import { MEMORY_MODULE, MEMORY_SETTINGS_PAGE } from '../constants/memory';
import { MEMORY_SETTING } from '../constants/memory-settings';

/** «Ресурси · Налаштування»: коли модуль вважає, що є привід попередити. */
export function buildMemorySettingsPage(ctx: ModulePagesContext): UiPage {
  return {
    id: MEMORY_SETTINGS_PAGE,
    module: MEMORY_MODULE,
    title: 'Налаштування',
    icon: { symbol: 'gearshape', tone: 'gray' },
    group: 'modules',
    children: [
      {
        id: 'tracking',
        type: 'section',
        children: [ctx.settingNode(MEMORY_SETTING.planEnabled), ctx.settingNode(MEMORY_SETTING.planWatch)],
      },
      {
        id: 'alerts',
        type: 'section',
        title: 'Коли попереджати',
        footer:
          'Що модуль вважає приводом попередити. Автоматично нічого не закривається: лише попередження і кнопка «Закрити». Які з цих попереджень отримувати, обирає кожен месенджер у своїх сповіщеннях.',
        children: [MEMORY_SETTING.alertLevel, MEMORY_SETTING.bigApp, MEMORY_SETTING.swapAlert, MEMORY_SETTING.repeat].map((key) => ctx.settingNode(key)),
      },
      {
        id: 'close',
        type: 'section',
        title: 'Закриття',
        footer: 'Кнопка «Закрити…» спершу закриває програму мʼяко, як ⌘Q, і чекає. Примусово — незбережене в програмі пропаде.',
        children: [MEMORY_SETTING.closeWait, MEMORY_SETTING.closeForce].map((key) => ctx.settingNode(key)),
      },
    ],
  };
}
