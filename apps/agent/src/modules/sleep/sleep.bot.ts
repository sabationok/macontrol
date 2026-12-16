import type { SleepTimerRecord } from '@macontrol/contracts';
import { Bot, BotAction, BotCtx, BotParams, BotScreen, BotSource, type BotMenu, type BotParamValue } from '../../bot';
import { EndAtSessionDto } from '../../mac-sessions/dto/end-at-session.dto';
import { ExtendSessionDto } from '../../mac-sessions/dto/extend-session.dto';
import { escapeHtml } from '../../common/escape-html';
import { formatHhmm } from '../../common/format-hhmm';
import { SleepTimersService } from '../../sleep-timers/sleep-timers.service';
import { MACONTROL_BOT } from '../constants/macontrol-bot';
import type { ModuleContext } from '../types/mac-module';
import type { ModuleSource } from '../types/module-source';
import { SLEEP_BOT_HISTORY_LIMIT } from './constants/sleep-limits';
import { parseMinutes } from './helpers/parse-minutes';
import { plannedMinutes } from './helpers/planned-minutes';
import { sleepTimerListItem } from './helpers/sleep-timer-list-item';

/** Хвилини на кнопках екрана `set`, по три в ряд. */
const MINUTES = [
  ['15', '30', '45'],
  ['60', '90', '120'],
];

/** Дії таймера сну і /sleep: головний екран, `set` (вибір хвилин) і `history` (останні таймери). */
@Bot(MACONTROL_BOT, { namespace: 'sleep', command: 'sleep', description: '🌙 Sleeper' })
export class SleepBot {
  constructor(private readonly _timers: SleepTimersService) {}

  /** `minutes` з кнопки бота; без нього — за вкладкою «Період» | «Час». Таймер, що йде, ставиться з нуля. */
  @BotAction('start')
  start(@BotParams('minutes') requested: BotParamValue | undefined, @BotCtx() ctx: ModuleContext, @BotSource() source: ModuleSource) {
    const minutes = parseMinutes(requested ?? plannedMinutes(ctx, new Date()));
    if (minutes !== null) ctx.sendToMac({ action: 'sleepTimer', value: minutes }, source);
  }

  @BotAction('stop')
  stop(@BotCtx() ctx: ModuleContext, @BotSource() source: ModuleSource) {
    ctx.sendToMac({ action: 'sleepTimer', value: 0 }, source);
  }

  /** Пауза: Mac поводиться як без таймера, залишок часу й налаштування таймера зберігаються. */
  @BotAction('pause')
  async pause(@BotCtx() ctx: ModuleContext, @BotSource() source: ModuleSource) {
    await ctx.pauseSession(source);
  }

  /** Продовжити таймер з паузи: залишок часу від зараз. */
  @BotAction('resume')
  async resume(@BotCtx() ctx: ModuleContext, @BotSource() source: ModuleSource) {
    await ctx.resumeSession(source);
  }

  @BotAction('extend')
  async extend(@BotParams('minutes') minutes: BotParamValue | undefined, @BotCtx() ctx: ModuleContext, @BotSource() source: ModuleSource) {
    await ctx.extendSession(ExtendSessionDto.parse({ minutes }).minutes, source);
  }

  @BotAction('endAt')
  async endAt(@BotParams('value') value: BotParamValue | undefined, @BotCtx() ctx: ModuleContext, @BotSource() source: ModuleSource) {
    await ctx.setSessionEndAt(EndAtSessionDto.parse({ value }).value, source);
  }

  @BotScreen()
  main(@BotCtx() ctx: ModuleContext): BotMenu {
    const { mac } = ctx;
    if (!mac) return { text: '💤 Mac офлайн', buttons: [] };
    const paused = ctx.session()?.phase === 'paused';
    const state = mac.sleepAt ? `Mac засне о <b>${formatHhmm(mac.sleepAt)}</b>` : paused ? '⏸ Таймер на паузі' : 'Таймера немає';
    const awake = mac.active && !mac.sleepAt ? '\nІде сесія Awake: таймер її завершить.' : '';
    const rows: BotMenu['buttons'] = [
      [{ label: mac.sleepAt || paused ? '⏱ Інший час' : '⏱ Поставити таймер', go: { screen: 'set' } }],
    ];
    if (mac.sleepAt) rows.push([{ label: '✖️ Скасувати', action: 'stop' }, { label: '⏸ Пауза', action: 'pause' }]);
    if (paused) rows.push([{ label: '✖️ Скасувати', action: 'stop' }, { label: '▶️ Продовжити', action: 'resume' }]);
    rows.push([{ label: '🕘 Історія', go: { screen: 'history' } }]);
    return { text: `<b>🌙 Sleeper</b>\n${state}${awake}`, buttons: rows };
  }

  /** Вибір хвилин ставить таймер з нуля і повертає на головний екран. */
  @BotScreen('set')
  set(@BotCtx() { mac }: ModuleContext): BotMenu {
    return {
      text: `<b>⏱ Через скільки заснути</b>\nЗасне, навіть якщо грає відео.${mac?.active ? '\nСесію Awake буде завершено.' : ''}`,
      buttons: MINUTES.map((row) =>
        row.map((minutes) => ({ label: `${minutes} хв`, action: 'start', params: { minutes }, go: { screen: '' } })),
      ),
      back: { screen: '' },
    };
  }

  @BotScreen('history')
  history(): BotMenu {
    return {
      text: `<b>🕘 Останні таймери</b>\n${historyLines(this._timers.findMany({ pagination: { limit: SLEEP_BOT_HISTORY_LIMIT } }))}`,
      buttons: [],
      back: { screen: '' },
    };
  }
}

function historyLines(timers: SleepTimerRecord[]): string {
  const lines = timers.map((timer) => {
    const item = sleepTimerListItem(timer);
    return `${escapeHtml(item.label)} — ${escapeHtml(item.value ?? '')}\n<i>${escapeHtml(item.hint ?? '')}</i>`;
  });
  return lines.length ? lines.join('\n') : 'Ще не було жодного';
}
