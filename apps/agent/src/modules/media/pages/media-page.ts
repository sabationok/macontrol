import { defineBind, defineProps, showUnless, showWhen } from '@macontrol/contracts';
import type { UiNode, UiPage, UiRow } from '@macontrol/contracts';

/** Рівень є (Mac звітує гучність / яскравість): повзунок живий; немає — сірий рядок з «—». */
/** Головна сторінка модуля: id збігається з id модуля. */
export const MEDIA_PAGE = 'media';

type Level = 'volume' | 'brightness';

/**
 * Сторінка «Медіа»: гучність, вимкнення звуку і яскравість вбудованого дисплея. Лише структура: рівні — з
 * `media.live.volume` / `mac.display.brightness`, іконка й перемикач звуку — з `media.view.*` (`mediaLive`), тож сторінка не
 * міняється, коли міняється звук.
 */
export function buildMediaPage(): UiPage {
  const children: UiNode[] = [
    { id: 'sound', type: 'section', title: 'Звук', children: [...levelRows('volume'), muteRow()] },
    {
      id: 'display',
      type: 'section',
      title: 'Екран',
      footer: 'Лише вбудований дисплей. Коли кришку закрито, яскравість не змінити.',
      children: levelRows('brightness'),
    },
    {
      id: 'keyboard',
      type: 'section',
      title: 'Клавіатура',
      footer: 'Недоступно.',
      children: [keyboardBacklightRow()],
    },
  ];
  return {
    id: MEDIA_PAGE,
    module: 'media',
    title: 'Медіа',
    icon: { symbol: 'speaker.wave.2.fill', tone: 'indigo' },
    group: 'modules',
    children,
  };
}

const LEVEL_ROW: Record<Level, Pick<UiRow, 'label' | 'icon'>> = {
  volume: { label: 'Гучність', icon: { symbol: 'speaker.wave.2.fill', tone: 'indigo' } },
  brightness: { label: 'Яскравість', icon: { symbol: 'sun.max.fill', tone: 'yellow' } },
};

/**
 * Повзунок рівня, поки Mac його звітує (значення в контрол — зі стейту), і сірий рядок без нього. Два вузли під
 * `show`, бо `disabled` контролу рядка стейт не задає.
 */
function levelRows(level: Level): UiRow[] {
  const path = level === 'volume' ? 'media.live.volume' : 'mac.display.brightness';
  const slider = (disabled: boolean): UiRow['control'] => ({
    type: 'slider',
    value: 0,
    min: 0,
    max: 100,
    step: 5,
    disabled,
    action: { module: 'media', name: level },
  });
  return [
    {
      id: level,
      type: 'row',
      ...LEVEL_ROW[level],
      control: slider(false),
      show: showUnless(path, 'null'),
      // Іконку гучності міняє «Без звуку».
      bind: defineProps<UiRow>(level === 'volume' ? { value: path, icon: 'media.view.volume.icon' } : { value: path }),
    },
    { id: `${level}.off`, type: 'row', ...LEVEL_ROW[level], value: '—', control: slider(true), show: showWhen(path, 'null') },
  ];
}

/** «Без звуку»: положення і сірий стан — з `media.view.mute` (сірий, поки Mac не звітує гучність). */
function muteRow(): UiRow {
  return {
    id: 'mute',
    type: 'row',
    label: 'Без звуку',
    icon: { symbol: 'speaker.slash.fill', tone: 'gray' },
    control: {
      type: 'switch',
      value: false,
      on: { module: 'media', name: 'mute', params: { value: true } },
      off: { module: 'media', name: 'mute', params: { value: false } },
    },
    bind: defineBind('switch', 'media.view.mute', { on: 'on', off: 'off', disabled: 'disabled' }, 'disabled'),
  };
}

/**
 * «Підсвітка»: лише заготовка, повзунок завжди вимкнений, без стейту. Контракт вимагає `action` у повзунка; дії
 * `media.keyboardBacklight` ще немає, вимкнений контрол її не викликає. TODO(cleanup): справжня дія, коли з'явиться воркер.
 */
function keyboardBacklightRow(): UiRow {
  return {
    id: 'keyboard.backlight',
    type: 'row',
    label: 'Підсвітка',
    icon: { symbol: 'light.max', tone: 'orange' },
    value: '—',
    control: { type: 'slider', value: 0, min: 0, max: 100, step: 5, disabled: true, action: { module: 'media', name: 'keyboardBacklight' } },
  };
}
