import type { UiPage } from '@macontrol/contracts';
import type { ModuleContext } from '../../modules/types/mac-module';
import { MEMORY_MODULE, MEMORY_SETTINGS_PAGE } from '../constants/memory';
import { MEMORY_SETTING } from '../constants/memory-settings';

/** «Памʼять · Налаштування»: коли модуль вважає, що є привід попередити. */
export function buildMemorySettingsPage(ctx: ModuleContext): UiPage {
  return {
    id: MEMORY_SETTINGS_PAGE,
    module: MEMORY_MODULE,
    title: 'Налаштування',
    icon: { symbol: 'gearshape', tone: 'gray' },
    group: 'modules',
    children: [
      {
        id: 'memory-alerts',
        type: 'section',
        title: 'Коли попереджати',
        footer:
          'Що Памʼять вважає приводом попередити. Автоматично нічого не закривається: лише попередження і кнопка «Закрити». Які з цих попереджень отримувати, обирає кожен месенджер у своїх сповіщеннях.',
        children: [MEMORY_SETTING.alertLevel, MEMORY_SETTING.bigApp, MEMORY_SETTING.swapAlert, MEMORY_SETTING.repeat].map((key) => ctx.settingNode(key)),
      },
      {
        id: 'memory-close',
        type: 'section',
        title: 'Закриття',
        footer: 'Кнопка «Закрити…» спершу закриває програму мʼяко, як ⌘Q, і чекає. Примусово — незбережене в програмі пропаде.',
        children: [MEMORY_SETTING.closeWait, MEMORY_SETTING.closeForce].map((key) => ctx.settingNode(key)),
      },
    ],
  };
}
