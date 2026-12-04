import type { UiPage } from '@macontrol/contracts';
import { buildPowerSettingsBlock } from '../../helpers/power-settings-block';
import type { ModuleContext } from '../../types/mac-module';
import { AWAKE_POWER_KEYS, AWAKE_SETTINGS_PAGE } from '../constants/awake-pages';

/**
 * Вкладка «Налаштування» (була «Налаштування сесії»): значення за замовчуванням для всіх сесій Awake — тривалість,
 * екран, кришка, коли повернути сон — за джерелом живлення. Сесія може їх перевизначити в акордеоні на головній.
 */
export function buildSessionSettingsPage(ctx: ModuleContext): UiPage {
  return {
    id: AWAKE_SETTINGS_PAGE,
    module: 'awake',
    title: 'Налаштування',
    icon: { symbol: 'slider.horizontal.3', tone: 'accent' },
    group: 'modules',
    children: [
      {
        id: 'defaults',
        type: 'section',
        footer:
          'Із закритою кришкою вбудований екран гасне одразу. «Гасити екран» діє, коли кришка відкрита або підключено зовнішній монітор. «Як у системі» означає налаштування з розділу «Замкнений екран».',
        children: [buildPowerSettingsBlock(ctx, 'awake', AWAKE_POWER_KEYS, 'defaults')],
      },
    ],
  };
}
