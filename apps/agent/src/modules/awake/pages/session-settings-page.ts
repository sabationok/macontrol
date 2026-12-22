import { defineProps, showWhen } from '@macontrol/contracts';
import type { UiPage, UiProgress } from '@macontrol/contracts';
import { buildPowerSettingsBlock } from '../../helpers/power-settings-block';
import type { ModuleContext } from '../../types/module-manifest';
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
      powerNowProgress(),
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
 * «Від мережі · 84%»: з якого джерела Mac працює, заряд смужкою (як «Зайнято» в Памʼяті) і коли джерело змінилось.
 * Легкий рядок замість плашки (owner, 2026-12-09). Тексти й тон — з `awake.view.powerNow*`, тож сторінка не
 * міняється від заряду; без Mac рядок схований.
 */
function powerNowProgress(): UiProgress {
  return {
    id: 'power-now',
    type: 'progress',
    label: 'Живлення',
    hint: POWER_NOW_TEXT,
    icon: { symbol: 'powerplug.fill', tone: 'green' },
    value: 0,
    max: 100,
    tone: 'green',
    bind: defineProps<UiProgress>({
      label: 'awake.view.powerNow.label',
      hint: 'awake.view.powerNow.hint',
      icon: 'awake.view.powerNow.icon',
      value: 'awake.view.powerNow.value',
      valueLabel: 'awake.view.powerNow.valueLabel',
      tone: 'awake.view.powerNow.tone',
    }),
    show: showWhen('mac.online', 'true'),
  };
}
