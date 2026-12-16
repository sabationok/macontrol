import { SLEEP_TIMER_PAGE } from '../constants/sleep-pages';
import { showWhen } from '@macontrol/contracts';
import type { UiNode, UiNotice, UiPage } from '@macontrol/contracts';
import { planTabsNode } from '../../helpers/plan-tabs-node';
import { sessionSettingsSection } from '../../helpers/power-settings-block';
import { type SessionCard, sessionButtons, sessionTimeRows, sessionTimerNodes } from '../../helpers/session-card';
import type { ModuleContext } from '../../types/mac-module';
import { SLEEP_POWER_KEYS } from '../constants/sleep-pages';
import { SLEEP_TIMER_OPTIONS } from '../constants/sleep-timer-options';
import { CUSTOM_DURATION } from '../../helpers/custom-duration';

/**
 * Таймер сесії — окремий блок угорі сторінки. Картка під ним починається з вкладок «Період» і «Час».
 * Одночасно працює одна сесія: старт таймера закриває Awake, старт Awake — таймер. Як і в Awake, що видно, вирішує
 * `show` за `sleep.session`: старт і скасування міняють лише стейт, не layout.
 */
export function buildTimerPage(ctx: ModuleContext): UiPage {
  const card = SLEEP_CARD;
  const children: UiNode[] = [
    planTabsNode(
      'sleep',
      { key: 'minutes', label: 'Тривалість', icon: { symbol: 'timer', tone: 'indigo' }, options: SLEEP_TIMER_OPTIONS, custom: CUSTOM_DURATION, session: true },
      { key: 'draft.until', icon: { symbol: 'clock', tone: 'indigo' }, label: 'Заснути о' },
    ),
    ...sessionTimeRows(card),
  ];
  // Як у макеті: акордеон у картці таймера, над кнопками.
  children.push(sessionSettingsSection(ctx, 'sleep', SLEEP_POWER_KEYS, 'sleep'));
  children.push(...sessionButtons(card));
  return {
    id: SLEEP_TIMER_PAGE,
    module: 'sleep',
    title: 'Sleeper',
    icon: { symbol: 'moon.zzz.fill', tone: 'indigo' },
    group: 'modules',
    children: [
      // Статус — плашкою згори, над карткою таймера (owner, 2026-12-10). Одна сесія за раз: поки йде Awake, таймера
      // немає, тож вистачає умови на Awake.
      awakeRunningNotice(),
      { id: 'timer', type: 'section', children: sessionTimerNodes(card) },
      {
        id: 'card',
        type: 'section',
        footer: 'Mac засне в зазначений час, навіть якщо грає відео. Таймер і сесія Awake не працюють разом: нова сесія завершує попередню.',
        children,
      },
      // Тривалість і «Заснути раніше» лише для цього таймера (без таймера — для наступного).
    ],
  };
}

/** Таймер і кнопки таймера сну. */
const SLEEP_CARD: SessionCard = {
  module: 'sleep',
  paths: { session: 'sleep.session', until: 'sleep.session.sleepAt', from: 'sleep.session.startedAt' },
  tone: 'indigo',
  timerId: 'countdown',
  buttonsId: 'buttons',
  texts: { running: 'Засинає', untilCaption: 'Засне о', planCaption: 'Старт — засне о', stop: 'Скасувати' },
  duration: { key: 'minutes', seconds: Object.fromEntries(SLEEP_TIMER_OPTIONS.map((o) => [o.value, Number(o.value) * 60])) },
};

function awakeRunningNotice(): UiNotice {
  return {
    id: 'awake-running',
    type: 'notice',
    variant: 'info',
    icon: { symbol: 'cup.and.saucer.fill', tone: 'orange' },
    title: 'Іде сесія Awake',
    text: 'Старт таймера її завершить',
    show: showWhen('sessions.active', 'awake'),
  };
}
