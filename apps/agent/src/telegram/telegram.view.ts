import type { TelegramState } from '@macontrol/contracts';
import { defineProps, type UiItem } from '@macontrol/contracts';
import { LinkedProfilesService } from '../devices';
import { drillListNode } from '../modules/helpers/drill-list-node';
import { TELEGRAM_BOT_SECTION, TELEGRAM_CHATS_PAGE, TELEGRAM_MANAGER_SECTION, TELEGRAM_OVERVIEW_PAGE, TELEGRAM_PAGE } from './constants/telegram-pages';
import { TelegramClientService } from './groups';
import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { SettingDefinition, SettingValue, UiChartPoint, UiPage } from '@macontrol/contracts';
import { BotCallsChartsService } from '../bot-journal';
import { counterChartPoints, StatsService, sumChartPoints, type StatsPeriodWindow } from '../stats';
import { TELEGRAM_COMMANDS_METRIC, TELEGRAM_EVENTS_STAT_NS } from './constants/telegram-metrics';
import { UiModuleView } from '../modules/declarations';
import type { ModuleContext } from '../modules/types/module-manifest';
import { TELEGRAM_SETTINGS } from './constants/telegram-settings';
import { telegramCommandSettings } from './helpers/telegram-command-settings';
import { TelegramNotificationsService } from './notifications';
import { BotCommandsService } from './services/bot-commands';
import { buildTelegramCommandsPage } from './pages/telegram-commands-page';
import { buildTelegramNotificationsPage } from './pages/telegram-notifications-page';
import { buildTelegramPage, buildTelegramSettingsPage, telegramPollingLive } from './pages/telegram-page';
import { buildTelegramStatsPage } from './pages/telegram-stats-page';
import { TelegramStateService } from './state/telegram-state.service';
import { TELEGRAM_MODULE, TelegramSettings, TelegramUiModule } from './telegram.decorators';

/**
 * Модуль Telegram у MaControl. Telegram тут у двох ролях: транспорт у нашого бота (Команди — що він приймає)
 * і центр сповіщень (Сповіщення — реєстр джерел). Дочірні вкладки: Команди, Сповіщення, Статистика.
 */
const TELEGRAM_ICON = { symbol: 'paperplane.fill', tone: 'accent' } as const;

// Лише доставляє сповіщення; температуру читає модуль «Стан Mac» (тому без дозволів).
@TelegramSettings((owner) => (owner as TelegramView).settings())
@TelegramUiModule({
  title: 'Telegram',
  icon: TELEGRAM_ICON,
  navigationSections: [
    { id: TELEGRAM_BOT_SECTION, title: 'Бот', icon: TELEGRAM_ICON },
    { id: TELEGRAM_MANAGER_SECTION, title: 'Менеджер', icon: { symbol: 'person.3.fill', tone: 'accent' } as const },
  ],
})
@Injectable()
export class TelegramView extends UiModuleView {
  constructor(
    // Lazy: BotCommandsService lives in TelegramModule, this manifest in ModulesModule.
    private readonly _moduleRef: ModuleRef,
    private readonly _calls: BotCallsChartsService,
    private readonly _state: TelegramStateService,
    private readonly _notifications: TelegramNotificationsService,
    private readonly _stats: StatsService,
    private readonly _profiles: LinkedProfilesService,
    private readonly _client: TelegramClientService,
  ) {
    super();
  }

  /** Перемикачі команд — з списку команд бота, сповіщень — з реєстру джерел: новий модуль одразу з'являється тут. */
  settings(): SettingDefinition[] {
    return [
      ...TELEGRAM_SETTINGS,
      ...telegramCommandSettings(this._botCommands().list()),
      ...this._notifications.settings(),
    ];
  }

  private _botCommands(): BotCommandsService {
    return this._moduleRef.get(BotCommandsService, { strict: false });
  }

  override live(): TelegramState['live'] {
    const { running, since } = this._state.state;
    return { running, since };
  }

  override botState(): TelegramState['bot'] {
    return { username: this._state.state.username };
  }

  override view(): Record<string, unknown> {
    const { username, running } = this._state.state;
    const owner = this._client.ownerId ?? this._client.configuredOwnerId;
    return {
      polling: telegramPollingLive(this._state.state),
      botName: username ? `@${username}` : null,
      ownerChat: owner,
      ownerStatus: owner ? { label: running ? 'Підключено' : 'Бот зупинено', tone: running ? 'green' : 'gray' } : undefined,
      keyStatus: this._client.configuredOwnerId ? 'Задано' : 'Не задано',
      chats: Object.fromEntries(this._profiles.list('telegram').map((profile) => [
        profile.id,
        { label: profile.blockedAt ? 'Заблоковано' : 'Доступ є', tone: profile.blockedAt ? 'red' : 'green' },
      ])),
    };
  }

  override pages(ctx: ModuleContext): UiPage[] {
    const overview = buildTelegramPage();
    const sources = this._notifications.sources();
    const chats: UiPage = {
      id: TELEGRAM_CHATS_PAGE,
      module: TELEGRAM_MODULE,
      title: 'Чати',
      icon: { symbol: 'bubble.left.and.bubble.right', tone: 'accent' },
      group: 'modules',
      scope: 'local',
      children: [drillListNode('chats', this._profiles.list('telegram')
        .filter((profile) => String(profile.externalId) !== this._client.configuredOwnerId)
        .map((profile) => ({
          id: String(profile.id),
          title: profile.username ? `@${profile.username}` : profile.name,
          children: [{
            id: 'status',
            type: 'item',
            title: 'Стан',
            bind: defineProps<UiItem>({ status: `telegram.view.chats.${profile.id}` }),
          }],
        })), { scope: 'web' })],
    };
    return [
      { ...overview, id: TELEGRAM_PAGE, title: 'Telegram' },
      ...[
        overview,
        chats,
        buildTelegramCommandsPage(ctx, this._botCommands().list()),
        buildTelegramNotificationsPage(ctx, sources, 'chat'),
        buildTelegramStatsPage(ctx, (metric, window) => this._statPoints(metric, window)),
        buildTelegramSettingsPage(ctx),
      ].map((page) => ({ ...page, module: TELEGRAM_BOT_SECTION, parent: page.id === TELEGRAM_OVERVIEW_PAGE ? TELEGRAM_PAGE : TELEGRAM_OVERVIEW_PAGE })),
    ];
  }

  /**
   * Лічильник Telegram за вікно: команди — виклики бота з джерелом telegram, решта — telegram.events; обидва разом
   * зі старими денними лічильниками журналу бота (bot.legacy), де жили ті самі ключі.
   */
  private _statPoints(metric: string, window: StatsPeriodWindow): UiChartPoint[] {
    if (metric === TELEGRAM_COMMANDS_METRIC) return this._calls.bySource(window, { telegram: '' });
    const { granularity, from, to } = window;
    const events = this._stats.timeline({ namespace: TELEGRAM_EVENTS_STAT_NS, granularity, from, to });
    return sumChartPoints(counterChartPoints(events, 'value', { [metric]: '' }), this._calls.legacy(window, { [metric]: '' }));
  }

  override onSettingChanged(key: string, value: SettingValue, ctx: ModuleContext) {
    // bot і commands.* обробляє TelegramBotListener; події агента (sleep, relay, bot) шле сам агент.
    // У telegram.env скрипта йдуть лише події, які шле скрипт (джерела з viaMac).
    const legacyKey = this._notifications.macSettingKey(key);
    if (!legacyKey) return;
    ctx.sendToMac({ action: 'setting', key: `telegram.${legacyKey}`, value: value ?? undefined }, 'web');
  }
}
