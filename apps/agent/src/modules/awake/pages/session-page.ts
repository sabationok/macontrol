import { AWAKE_PAGE } from '../constants/awake-pages';
import { defineProps, showUnless, showWhen } from '@macontrol/contracts';
import type { UiButton, UiNode, UiPage, UiRow } from '@macontrol/contracts';
import type { ModuleContext } from '../../types/mac-module';
import { DURATION_OPTIONS } from '../constants/awake-settings';
import { planTabsNode } from '../../helpers/plan-tabs-node';
import { sessionSettingsSection } from '../../helpers/power-settings-block';
import { AWAKE_POWER_KEYS } from '../constants/awake-pages';
import { type SessionCard, sessionBlockedNotice, sessionButtons, sessionTimeRows, sessionTimerNodes } from '../../helpers/session-card';
import { sleepRows } from '../helpers/sleep-row';
import { CUSTOM_DURATION } from '../../helpers/custom-duration';

/** Сесія йде / ні: за цією гілкою AppState перемикаються таймер, кнопки й «зараз»-дії. */
const SESSION = 'awake.session';

/**
 * Таймер сесії — окремий блок угорі сторінки. Картка під ним починається з вкладок «Період» і «Час».
 * Layout не залежить від того, чи сесія йде: що з чого видно, вирішує `show` за `awake.session` (скіл `sdui`
 * «State, bind, show»), тож старт, стоп і пауза міняють лише стейт. Без сесії — «Старт»; під час неї — «Стоп | Пауза»,
 * на паузі — «Стоп | Продовжити», без підтверджень. Під карткою — акордеон «Розширені налаштування» сесії.
 */
export function buildSessionPage(ctx: ModuleContext): UiPage {
  const card: SessionCard = AWAKE_CARD;
  const session: UiNode[] = [
    planTabsNode(
      'awake',
      { key: 'duration', label: 'Тривалість', icon: { symbol: 'timer', tone: 'accent' }, options: DURATION_OPTIONS, custom: CUSTOM_DURATION, session: true },
      { key: 'draft.until', icon: { symbol: 'clock', tone: 'accent' }, label: 'Не спати до' },
    ),
    ...sessionTimeRows(card),
    // Видно завжди (owner, 2026-11-28): під час сесії вони діють на «Старт», що її перезапускає.
    ctx.settingNode('draft.start.display.off'),
    ctx.settingNode('draft.start.lock'),
    sleepBlockedRow(),
    // Як у макеті: акордеон у картці сесії, між перемикачами старту і кнопками.
    sessionSettingsSection(ctx, 'awake', AWAKE_POWER_KEYS, 'awake'),
    ...sessionButtons(card),
    { id: 'now', type: 'buttons', buttons: sessionNowButtons(), show: showUnless(SESSION, 'null') },
  ];

  const children: UiNode[] = [
    // Статуси — плашками згори, над карткою (owner, 2026-12-10): без дозволу на керування сном сесію не запустити
    // (причину дає стейт, «Старт» сірий).
    sessionBlockedNotice('awake'),
    { id: 'timer', type: 'section', children: sessionTimerNodes(card) },
    {
      id: 'card',
      type: 'section',
      footer: 'Mac не засинає навіть із закритою кришкою. Сон повертається сам після таймера, при низькому заряді або перегріві, і коли ти виходиш з аппки.',
      children: session,
    },
    // Ті самі рядки, що у вкладці «Налаштування», лише для цієї сесії (без сесії — для наступної).
    // Під час сесії «Погасити зараз» уже є в картці: окремий рядок був би дублем.
    { id: 'screen', type: 'section', show: showWhen(SESSION, 'null'), children: displayOffNowRows() },
    { id: 'state', type: 'section', title: 'Стан', show: showWhen('mac.online', 'true'), children: stateRows() },
  ];
  return {
    id: AWAKE_PAGE,
    module: 'awake',
    title: 'Awake',
    icon: { symbol: 'cup.and.saucer.fill', tone: 'orange' },
    group: 'modules',
    children,
  };
}

/** Таймер і кнопки сесії Awake. */
const AWAKE_CARD: SessionCard = {
  module: 'awake',
  paths: { session: SESSION, until: 'awake.session.until', from: 'awake.session.startedAt' },
  tone: 'orange',
  timerId: 'timer',
  buttonsId: 'buttons',
  texts: { running: 'Не спить', untilCaption: 'Не спить до', planCaption: 'Старт — до', stop: 'Стоп' },
  duration: { key: 'duration', seconds: Object.fromEntries(DURATION_OPTIONS.map((o) => [o.value, Number(o.value) * 60])) },
};

/**
 * Сесія вже йде: погасити чи заблокувати можна будь-коли кнопкою під «Стоп». Обидві кнопки є завжди, навіть якщо
 * перемикач спрацював на старті: Mac могли вже розблокувати.
 */
function sessionNowButtons(): UiButton[] {
  return [
    { id: 'now.display.off', label: 'Погасити зараз', variant: 'plain', action: { module: 'awake', name: 'displayOff' } },
    { id: 'now.lock', label: 'Заблокувати зараз', variant: 'plain', action: { module: 'awake', name: 'lock' } },
  ];
}

/** Сон вимкнено, а сесії немає (`mac.sleep.blockedBy` рахує сервер). */
function sleepBlockedRow(): UiRow {
  return {
    id: 'sleep-blocked',
    type: 'row',
    label: 'Сон заблоковано поза аппкою',
    dot: { tone: 'red' },
    hint: 'Скрипт не працює, а сон вимкнено',
    show: showWhen('mac.sleep.blockedBy', 'other'),
    control: {
      type: 'button',
      button: { id: 'restore-sleep', label: 'Повернути сон', variant: 'plain', action: { module: 'awake', name: 'restoreSleep' } },
    },
  };
}

/** Дія, а не налаштування: тому тут, а не в «Налаштуваннях сесії». Поки Mac офлайн — та сама кнопка сіра. */
function displayOffNowRows(): UiRow[] {
  const row = (online: boolean): UiRow => ({
    id: online ? 'display-off-now' : 'display-off-now-offline',
    type: 'row',
    label: 'Погасити екран зараз',
    show: showWhen('mac.online', online ? 'true' : 'false'),
    control: {
      type: 'button',
      button: { id: 'display-off', label: 'Погасити', variant: 'plain', disabled: !online, action: { module: 'awake', name: 'displayOff' } },
    },
  });
  return [row(true), row(false)];
}

/** Тексти зі стейту (`mac.view.*`, модуль «Стан Mac»): сторінка не міняється разом із зарядом і температурою. */
function stateRows(): UiRow[] {
  return [
    ...sleepRows(),
    {
      id: 'battery',
      type: 'row',
      label: 'Батарея',
      value: '—',
      icon: { symbol: 'battery.75', tone: 'green' },
      bind: defineProps<UiRow>({ value: 'mac.view.batteryPower' }),
    },
    {
      id: 'thermal',
      type: 'row',
      label: 'Температура',
      value: '—',
      icon: { symbol: 'thermometer.medium', tone: 'green' },
      bind: defineProps<UiRow>({ value: 'mac.view.thermal', icon: 'mac.view.thermalIcon' }),
    },
  ];
}
