import type { UiPage } from '@macontrol/contracts';
import { buildPowerSettingsBlock } from '../../helpers/power-settings-block';
import type { ModuleContext } from '../../types/module-manifest';
import { SLEEP_POWER_KEYS, SLEEP_SETTINGS_PAGE } from '../constants/sleep-pages';

/**
 * Вкладка «Налаштування» Sleeper: значення за замовчуванням для всіх таймерів — тривалість і коли заснути раніше
 * (переїхали з системних «Налаштувань»), за джерелом живлення. Таймер може їх перевизначити в акордеоні на головній.
 */
export function buildSleepSettingsPage(ctx: ModuleContext): UiPage {
  const power = buildPowerSettingsBlock(ctx, 'sleep', SLEEP_POWER_KEYS, 'defaults');
  const footer = '«Заснути раніше» діє, поки йде таймер: Mac засне до часу, якщо заряд упаде нижче порога або він перегріється.';
  return {
    id: SLEEP_SETTINGS_PAGE,
    module: 'sleep',
    title: 'Налаштування',
    icon: { symbol: 'slider.horizontal.3', tone: 'indigo' },
    group: 'modules',
    children: [{
      ...power,
      tabs: power.tabs.map((tab) => ({
        ...tab,
        children: [{ id: 'defaults', type: 'section', footer, children: tab.children }],
      })),
    }],
  };
}
