import { defineProps, showUnless, showWhen } from '@macontrol/contracts';
import type { UiButton, UiNode, UiPage, UiRow } from '@macontrol/contracts';
import type { ModuleContext } from '../../types/mac-module';
import { DURATION_OPTIONS } from '../constants/awake-settings';
import { UNTIL_OPTIONS } from '../../constants/until-options';
import { planTabsNode } from '../../helpers/plan-tabs-node';
import { sessionSettingsSection } from '../../helpers/power-settings-block';
import { AWAKE_POWER_KEYS } from '../constants/awake-pages';
import { type SessionCard, sessionButtons, sessionTimerNodes } from '../../helpers/session-card';
import { sleepRows } from '../helpers/sleep-row';

/** Сесія йде / ні: за цією гілкою AppState перемикаються таймер, кнопки й «зараз»-дії. */
const SESSION = 'sessions.awake';

/**
 * Сторінка «Сесія»: великий таймер зверху, вкладки «Період» | «Час», перемикачі старту і кнопки внизу.
 * Layout не залежить від того, чи сесія йде: що з чого видно, вирішує `show` за `sessions.awake` (скіл `sdui`
 * «State, bind, show»), тож старт, стоп і пауза міняють лише стейт. Без сесії — «Старт»; під час неї — «Стоп | Пауза»,
 * на паузі — «Стоп | Продовжити», без підтверджень. Під карткою — акордеон «Розширені налаштування» сесії.
 */
export function buildSessionPage(ctx: ModuleContext): UiPage {
  // Без дозволу на керування сном сесію не почати: кажемо чому, а не лишаємо кнопку, яка нічого не зробить.
  const blocked = ctx.missingPermission('sleepControl');
  const card: SessionCard = { ...AWAKE_CARD, blocked };
  const session: UiNode[] = [
    ...(blocked ? [noPermissionRow(blocked)] : []),
    ...sessionTimerNodes(card),
    planTabsNode(
      ctx,
      'awake',
      { key: 'duration', label: 'Тривалість', options: DURATION_OPTIONS, session: true },
      { key: 'until', label: 'Не спати до', options: UNTIL_OPTIONS },
    ),
    // Видно завжди (owner, 2026-11-28): під час сесії вони діють на «Старт», що її перезапускає.
    ctx.settingNode('startDisplayOff'),
    ctx.settingNode('startLock'),
    sleepBlockedRow(),
    // Як у макеті: акордеон у картці сесії, між перемикачами старту і кнопками.
    sessionSettingsSection(ctx, 'awake', AWAKE_POWER_KEYS, 'sessions.awake'),
    ...sessionButtons(card),
    { id: 'session-now', type: 'buttons', buttons: sessionNowButtons(), show: showUnless(SESSION, 'null') },
  ];

  const children: UiNode[] = [
    {
      id: 'session',
      type: 'section',
      footer: 'Mac не засинає навіть із закритою кришкою. Сон повертається сам після таймера, при низькому заряді або перегріві, і коли ти виходиш з аппки.',
      children: session,
    },
    // Ті самі рядки, що у вкладці «Налаштування», лише для цієї сесії (без сесії — для наступної).
    // Під час сесії «Погасити зараз» уже є в картці: окремий рядок був би дублем.
    { id: 'screen', type: 'section', show: showWhen(SESSION, 'null'), children: displayOffNowRows() },
    { id: 'state', type: 'section', title: 'Стан', show: showWhen('system.online', 'true'), children: stateRows() },
  ];
  return {
    id: 'session',
    module: 'awake',
    title: 'Awake',
    icon: { symbol: 'cup.and.saucer.fill', tone: 'orange' },
    group: 'modules',
    children,
  };
}

/** Таймер і кнопки сесії Awake. */
const AWAKE_CARD: Omit<SessionCard, 'blocked'> = {
  module: 'awake',
  paths: { session: SESSION, until: 'sessions.awake.until', from: 'sessions.awake.startedAt' },
  tone: 'orange',
  timerId: 'timer',
  buttonsId: 'session-buttons',
  texts: { running: 'Не спить', untilCaption: 'Не спить до', planCaption: 'Старт — до', stop: 'Стоп' },
};

/**
 * Сесія вже йде: погасити чи заблокувати можна будь-коли кнопкою під «Стоп». Обидві кнопки є завжди, навіть якщо
 * перемикач спрацював на старті: Mac могли вже розблокувати.
 */
function sessionNowButtons(): UiButton[] {
  return [
    { id: 'session-display-off-now', label: 'Погасити зараз', variant: 'plain', action: { module: 'awake', name: 'displayOff' } },
    { id: 'session-lock-now', label: 'Заблокувати зараз', variant: 'plain', action: { module: 'awake', name: 'lock' } },
  ];
}

function noPermissionRow(reason: string): UiRow {
  return { id: 'no-permission', type: 'row', label: 'Сесію не запустити', dot: { tone: 'red' }, hint: reason };
}

/** Сон вимкнено, а сесії немає (`system.sleepBlockedOutside` рахує сервер). */
function sleepBlockedRow(): UiRow {
  return {
    id: 'sleep-blocked',
    type: 'row',
    label: 'Сон заблоковано поза аппкою',
    dot: { tone: 'red' },
    hint: 'Скрипт не працює, а сон вимкнено',
    show: showWhen('system.sleepBlockedOutside', 'true'),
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
    show: showWhen('system.online', online ? 'true' : 'false'),
    control: {
      type: 'button',
      button: { id: 'display-off', label: 'Погасити', variant: 'plain', disabled: !online, action: { module: 'awake', name: 'displayOff' } },
    },
  });
  return [row(true), row(false)];
}

/** Тексти зі стейту (`live.system.*`, модуль «Стан Mac»): сторінка не міняється разом із зарядом і температурою. */
function stateRows(): UiRow[] {
  return [
    ...sleepRows(),
    {
      id: 'battery',
      type: 'row',
      label: 'Батарея',
      value: '—',
      icon: { symbol: 'battery.75', tone: 'green' },
      bind: defineProps<UiRow>({ value: 'live.system.batteryPower' }),
    },
    {
      id: 'thermal',
      type: 'row',
      label: 'Температура',
      value: '—',
      icon: { symbol: 'thermometer.medium', tone: 'green' },
      bind: defineProps<UiRow>({ value: 'live.system.thermal', icon: 'live.system.thermalIcon' }),
    },
  ];
}
