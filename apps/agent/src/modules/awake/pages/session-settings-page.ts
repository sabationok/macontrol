import { defineProps, showWhen } from '@macontrol/contracts';
import type { UiNotice, UiPage } from '@macontrol/contracts';
import { buildPowerSettingsBlock } from '../../helpers/power-settings-block';
import type { ModuleContext } from '../../types/mac-module';
import { AWAKE_POWER_KEYS, AWAKE_SETTINGS_PAGE, POWER_NOW_TEXT } from '../constants/awake-pages';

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
      powerNowNotice(),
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

/**
 * «Зараз: від мережі · 84%»: з якого джерела Mac працює і коли воно змінилось. Тексти — з `live.awake.powerNow*`,
 * тож сторінка не міняється від заряду; без Mac рядок схований.
 */
function powerNowNotice(): UiNotice {
  return {
    id: 'power-now',
    type: 'notice',
    variant: 'info',
    icon: { symbol: 'powerplug.fill', tone: 'green' },
    title: 'Зараз',
    text: POWER_NOW_TEXT,
    bind: defineProps<UiNotice>({ title: 'live.awake.powerNow', text: 'live.awake.powerNowText', icon: 'live.awake.powerNowIcon' }),
    show: showWhen('system.online', 'true'),
  };
}
