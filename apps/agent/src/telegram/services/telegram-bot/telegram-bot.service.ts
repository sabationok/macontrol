import type { InlineKeyboardMarkup } from 'telegraf/types';
import { Agent } from 'node:https';
import { setTimeout as delay } from 'node:timers/promises';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { BindNode } from '@my-nestjs-kit/nodes';
import { Context, Telegraf } from 'telegraf';
import type { Chat, Message, User } from 'telegraf/types';
import type { BotMenu, BotNamespace, BotViaInfo } from '../../../bot';
import { AppException } from '../../../common/app-exception';
import { AGENT_CONFIG, type AgentConfig } from '../../../config/agent-config';
import { DebugRecorderService } from '../../../debug';
import type { MessagingPlace } from '../../../modules/types/module-messaging';
import { ModulesService } from '../../../modules/modules.service';
import { TRANSPORT_HOST } from '../../../transports/transports.service';
import { TELEGRAM_MENU_BUTTON_KEY, type TelegramMenuButton } from '../../constants/telegram-settings';
import { TELEGRAM_EVENTS_STAT_NS, TELEGRAM_METRICS } from '../../constants/telegram-metrics';
import { StatsService } from '../../../stats';
import type { TelegramAddresseeDto } from '../../groups/dto/telegram-addressee.dto';
import { classifySendError } from '../../groups/helpers/classify-send-error';
import { toChatId } from '../../groups/helpers/to-chat-id';
import { TelegramClientService } from '../../groups/telegram-client.service';
import { TelegramGroupsListener } from '../../groups/telegram-groups.listener';
import type { TelegramSendResult } from '../../groups/types/telegram-send-result.types';
import { describeError } from '../../helpers/describe-error';
import { webAppUrl } from '../../helpers/web-app-url';
import { readTelegramEnv } from '../../helpers/read-telegram-env';
import { telegramCommandSettingKey } from '../../helpers/telegram-command-setting-key';
import { TelegramStateService } from '../../state/telegram-state.service';
import type { TelegramEnv } from '../../types/telegram-env.types';
import { TelegramLastMessageService } from '../telegram-last-message.service';
import { TelegramPairService } from '../telegram-pair';
import { LinkedProfilesService } from '../../../devices';
import { telegramClaimant } from '../../helpers/telegram-claimant';
import { BOT_DESCRIPTION } from './constants/bot-description';
import { BOT_TEXTS } from './constants/bot-texts';
import { MENU_REFRESH_MS } from './constants/menu-refresh-ms';
import { ALLOWED_UPDATES, MISSED_UPDATES_LIMIT, STOP_RETRY_LIMIT, STOP_RETRY_MS } from './constants/polling';
import { buildBotCommands } from './helpers/build-bot-commands';
import { buildHomeKeyboard } from './helpers/build-home-keyboard';
import { buildHelpText } from './helpers/build-help-text';
import { buildMenuKeyboard } from './helpers/build-menu-keyboard';
import { buildStartKeyboard } from './helpers/build-start-keyboard';
import { decodeCallback } from './helpers/callback-data';
import { decideUpdateAccess, type UpdateAccess } from './helpers/decide-update-access';
import { manifestBotCommands } from './helpers/manifest-bot-commands';
import { isOwnerChat, isOwnerUser } from './helpers/is-owner-chat';
import { formatClockSeconds } from './helpers/format-clock-seconds';
import { RefusalThrottle } from './helpers/refusal-throttle';
import { showMenu } from './helpers/show-menu';
import { tapTelegramDebug } from './helpers/tap-debug';

/**
 * Telegram-бот MaControl: long polling, команди складаються з модулів. Модуль із `bot` дає вхідну команду
 * (`/awake`) з інлайн-меню, по якому ходять вглиб екранами (`nav:awake:sleep`). Команд другого рівня немає.
 * Усі дії йдуть через ModulesService, він і пише їх у журнал бота; тут лише лічильники Telegram (відмови, сповіщення).
 */
@Injectable()
@BindNode({ bindings: [{ host: TRANSPORT_HOST, key: 'telegram' }] })
export class TelegramBotService {
  private readonly _logger = new Logger(TelegramBotService.name);
  private _loggedMissingHttps = false;
  private _bot: Telegraf | null = null;
  private _env: TelegramEnv | null = null;
  private readonly _refusals = new RefusalThrottle();

  /** Транспорт `telegram` для сторінки Агента (вузол хоста `transport`). */
  readonly id = 'telegram' as const;
  readonly title = 'Telegram';
  readonly icon = { symbol: 'paperplane.fill', tone: 'accent' as const };

  constructor(
    private readonly _modules: ModulesService,
    private readonly _state: TelegramStateService,
    private readonly _stats: StatsService,
    private readonly _client: TelegramClientService,
    private readonly _groups: TelegramGroupsListener,
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _debug: DebugRecorderService,
    private readonly _pair: TelegramPairService,
    private readonly _profiles: LinkedProfilesService,
    private readonly _lastMessage: TelegramLastMessageService,
    private readonly _moduleRef: ModuleRef,
  ) {}

  status() {
    return { online: this._state.state.running, hint: this._state.state.running ? 'Polling працює' : 'Бот вимкнено або немає telegram.env' };
  }

  start(): void {
    if (this._bot) return;
    const env = readTelegramEnv();
    if (!env) {
      this._logger.warn('telegram.env без TG_BOT_TOKEN або TG_CHAT_ID, бот не запущено');
      return;
    }
    // IPv4: у частині мереж IPv6 до api.telegram.org висить і рветься через хвилину,
    // а Telegraf сам на IPv4 не перемикається (setMyCommands і polling мовчки зависали).
    const agent = new Agent({ keepAlive: true, family: 4 });
    // apiRoot є лише з локальним mock-сервером; для http Telegraf сам відкидає https-агент.
    const bot = new Telegraf(env.token, { telegram: env.apiRoot ? { agent, apiRoot: env.apiRoot } : { agent } });
    if (env.apiRoot) this._logger.warn(`Bot API: локальний mock ${env.apiRoot}`);
    this._lastMessage.attach(bot);
    // Журнал Debug бачить кожен апдейт, навіть відхилений перевіркою доступу.
    tapTelegramDebug(bot, this._debug, (ctx) => {
      const message = ctx.message;
      return message?.chat.type === 'private' && 'text' in message && this._pair.isPairMessage(message.chat.id, message.text);
    });
    this._register(bot, env);
    this._bot = bot;
    this._env = env;
    this._client.attach(bot.telegram, env);
    void this._launch(bot, env);
  }

  stop(): void {
    const bot = this._bot;
    if (!bot) return;
    this._bot = null;
    this._env = null;
    this._client.detach();
    this._stopPolling(bot);
    this._state.setRunning(false);
  }

  /** Перемикач команди в модулі Telegram або прив'язана група змінились: оновлюємо меню команд Telegram. */
  async refreshCommands(): Promise<void> {
    const bot = this._bot;
    const env = this._env;
    if (!bot || !env) return;
    await this._setCommands(bot, env);
  }

  async refreshMenuButton(): Promise<void> {
    const bot = this._bot;
    const env = this._env;
    if (bot && env) await this._setMenuButton(bot, env);
  }

  /**
   * Сповіщення (HTML): без адресата — в чат власника, з адресатом — у його чат і топік. Бот вимкнено — мовчки нічого;
   * збій лише в лог, бо подію вже записано. Результат потрібен черзі групи: чекати, створити топік заново чи здатись.
   */
  async notify(html: string, to?: TelegramAddresseeDto, keyboard?: InlineKeyboardMarkup): Promise<TelegramSendResult> {
    const bot = this._bot;
    const env = this._env;
    if (!bot || !env) return { ok: false, reason: 'stopped' };
    try {
      await bot.telegram.sendMessage(to ? toChatId(to.chatId) : env.chatId, html, {
        parse_mode: 'HTML',
        ...(keyboard ? { reply_markup: keyboard } : {}),
        ...(to?.threadId !== undefined ? { message_thread_id: to.threadId } : {}),
      });
      this._count(TELEGRAM_METRICS.notify);
      return { ok: true };
    } catch (error) {
      const failure = classifySendError(error);
      // `429` у групі — не збій, а пауза: чергу групи веде TelegramGroupDeliveryService, він же рахує `groups.events`.
      if (failure.reason === 'rateLimited' && to) {
        this._logger.warn(`Telegram просить зачекати ${failure.retryAfterMs} мс перед сповіщенням у групу`);
        return failure;
      }
      this._logger.error(`Сповіщення в Telegram не надіслано: ${describeError(error, env.token)}`);
      this._count(TELEGRAM_METRICS.notifyFailed);
      return failure;
    }
  }

  /** Група, якій востаннє ставили меню команд: з неї його прибирають, коли дозвіл знято або він перейшов до іншої. */
  private _menuChatId: number | string | null = null;

  /**
   * Меню команд: загальне (`BotCommandScopeDefault`) і те саме для прив'язаної групи (`BotCommandScopeChat`), якщо
   * команди в групі ввімкнені (`groups.commands`); вимкнені — меню групи прибирається. Кожен виклик окремо: збій
   * одного не скасовує інший.
   */
  private async _setCommands(bot: Telegraf, env: TelegramEnv) {
    const commands = buildBotCommands(this._namespaces('topic').filter((ns) => !ns.privateChat));
    const publicCommands = buildBotCommands(this._namespaces('chat').filter((ns) => !ns.privateChat));
    const pair = { command: 'pair', description: 'Підключити пристрій' };
    const privateCommands = [...publicCommands, pair];
    const ownerCommands = [...buildBotCommands(this._namespaces()), pair];
    try {
      await bot.telegram.setMyCommands(commands, { scope: { type: 'default' } });
    } catch (error) {
      this._logger.warn(`setMyCommands не вдався: ${describeError(error, env.token)}`);
    }
    for (const [scope, list] of [
      [{ type: 'all_private_chats' }, privateCommands],
      [{ type: 'chat', chat_id: env.chatId }, ownerCommands],
    ] as const) {
      try {
        await bot.telegram.setMyCommands(list, { scope });
      } catch (error) {
        this._logger.warn(`setMyCommands для приватного чату не вдався: ${describeError(error, env.token)}`);
      }
    }
    const groupChatId = this._groups.commandsChatId();
    // Меню прибирається з групи, де команди вимкнули, і з групи, з якої зняли дозвіл (бот у ній лишився).
    const stale = new Set([this._menuChatId, groupChatId === null ? this._groups.boundChatId() : null]);
    stale.delete(groupChatId);
    stale.delete(null);
    for (const chatId of stale) {
      try {
        await bot.telegram.deleteMyCommands({ scope: { type: 'chat', chat_id: chatId as number | string } });
      } catch (error) {
        this._logger.warn(`deleteMyCommands для групи не вдався: ${describeError(error, env.token)}`);
      }
    }
    this._menuChatId = groupChatId;
    if (groupChatId === null) return;
    try {
      await bot.telegram.setMyCommands(commands, { scope: { type: 'chat', chat_id: groupChatId } });
    } catch (error) {
      this._logger.warn(`setMyCommands для групи не вдався: ${describeError(error, env.token)}`);
    }
  }

  /**
   * Опис бота (owner, 2026-12-10): він публічний, тож без адрес і IP — лише куди дивитись. Самі адреси — у
   * закріпленому повідомленні в чаті власника (`WebUiPinService`).
   */
  private async _setDescription(bot: Telegraf, env: TelegramEnv) {
    try {
      await bot.telegram.setMyShortDescription(BOT_DESCRIPTION);
      await bot.telegram.setMyDescription(BOT_DESCRIPTION);
    } catch (error) {
      this._logger.warn(`setMyDescription не вдався: ${describeError(error, env.token)}`);
    }
  }

  /**
   * Кнопка меню в чаті власника відкриває Web UI або команди. Для режиму Web UI потрібна HTTPS-адреса.
   */
  private async _setMenuButton(bot: Telegraf, env: TelegramEnv) {
    const url = webAppUrl(this._config.webUrl);
    const chatId = Number(env.chatId);
    const mode = this._modules.context('telegram').setting<TelegramMenuButton>(TELEGRAM_MENU_BUTTON_KEY);
    if (!Number.isSafeInteger(chatId)) return;
    if (!url && !this._loggedMissingHttps) {
      this._loggedMissingHttps = true;
      this._logger.log('Web UI без HTTPS-адреси. Кнопки Mini App приховано, у меню чату доступні команди.');
    }
    try {
      if (mode === 'commands' || !url) await bot.telegram.setChatMenuButton({ chatId, menuButton: { type: 'commands' } });
      else await bot.telegram.setChatMenuButton({ chatId, menuButton: { type: 'web_app', text: 'Web UI', web_app: { url } } });
    } catch (error) {
      this._logger.warn(`setChatMenuButton не вдався: ${describeError(error, env.token)}`);
    }
  }

  private async _launch(bot: Telegraf, env: TelegramEnv) {
    await this._setCommands(bot, env);
    await this._setDescription(bot, env);
    await this._setMenuButton(bot, env);
    // Бот могли зупинити, поки йшов setMyCommands: тоді polling уже не запускаємо.
    if (this._bot !== bot) return;
    await this._answerMissed(bot, env);
    if (this._bot !== bot) return;
    try {
      // Список явний: без нього Telegram лишає попередній, а `my_chat_member` потрібен групам.
      await bot.launch({ dropPendingUpdates: true, allowedUpdates: [...ALLOWED_UPDATES] }, () => {
        if (this._bot !== bot) return;
        this._client.cacheUsername(bot.botInfo?.username ?? null);
        this._state.setRunning(true, this._client.username);
      });
    } catch (error) {
      if (this._bot === bot) {
        this._bot = null;
        this._client.detach();
        this._state.setRunning(false);
        this._logger.error(`Telegram-бот не запустився: ${describeError(error, env.token)}`);
      }
    }
  }

  /**
   * Те, що прийшло, поки агент не працював. Команди й кнопки власника із запізненням не виконуємо (заснути «зараз»
   * через десять хвилин ніхто не чекає), але й не ковтаємо мовчки: одна відповідь «повтори» на чат. Зміни членства
   * бота в групах обробляємо як звичайно. Решту далі скидає `dropPendingUpdates`.
   */
  private async _answerMissed(bot: Telegraf, env: TelegramEnv) {
    try {
      await bot.telegram.deleteWebhook();
      const updates = await bot.telegram.getUpdates(0, MISSED_UPDATES_LIMIT, 0, [...ALLOWED_UPDATES]);
      const told = new Set<string>();
      for (const update of updates) {
        if ('my_chat_member' in update) {
          if (isOwnerUser(update.my_chat_member.from, env.chatId)) this._profiles.touch(telegramClaimant(update.my_chat_member.from));
          await this._groups.onMyChatMember(update.my_chat_member);
        } else if ('callback_query' in update) {
          const query = update.callback_query;
          if (this._access(env, query.message?.chat, query.from, undefined, true) !== 'handle') continue;
          if (isOwnerUser(query.from, env.chatId)) this._profiles.touch(telegramClaimant(query.from));
          await bot.telegram.answerCbQuery(query.id, BOT_TEXTS.missedShort).catch(() => undefined);
        } else if ('message' in update) {
          const message = update.message;
          const isCommand = 'entities' in message && message.entities?.some((entity) => entity.type === 'bot_command' && entity.offset === 0);
          if (!isCommand || this._access(env, message.chat, message.from, message, false) !== 'handle') continue;
          if (message.from && isOwnerUser(message.from, env.chatId)) this._profiles.touch(telegramClaimant(message.from));
          const threadId = message.is_topic_message ? message.message_thread_id : undefined;
          const key = `${message.chat.id}:${threadId ?? ''}`;
          if (told.has(key)) continue;
          told.add(key);
          await bot.telegram.sendMessage(message.chat.id, BOT_TEXTS.missed, threadId === undefined ? {} : { message_thread_id: threadId });
        }
      }
    } catch (error) {
      this._logger.warn(`Пропущені оновлення не оброблено: ${describeError(error, env.token)}`);
    }
  }

  /** Чи обробляти оновлення: одне рішення для polling-у і для пропущених оновлень. */
  private _access(env: TelegramEnv, chat: Chat | undefined, from: User | undefined, message: Message | undefined, isCallback: boolean): UpdateAccess {
    return decideUpdateAccess({
      ownerId: env.chatId,
      chat,
      from,
      senderChat: message?.sender_chat,
      isCallback,
      isPairMessage: chat?.type === 'private' && message !== undefined && 'text' in message && this._pair.isPairMessage(chat.id, message.text),
      isBoundGroup: this._groups.isBoundChat(chat?.id),
      groupCommands: this._groups.commandsEnabled(),
      isTopicService: message !== undefined && ('forum_topic_closed' in message || 'forum_topic_reopened' in message),
    });
  }

  /** Поки polling не стартував (getMe, deleteWebhook), stop кидає помилку: повторюємо, доки він з'явиться. */
  private _stopPolling(bot: Telegraf) {
    const tryStop = () => {
      try {
        bot.stop('stop');
        return true;
      } catch {
        return false;
      }
    };
    if (tryStop()) return;
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (tryStop() || attempts >= STOP_RETRY_LIMIT) clearInterval(timer);
    }, STOP_RETRY_MS);
    timer.unref();
  }

  private _register(bot: Telegraf, env: TelegramEnv) {
    bot.catch((error) => this._logger.error(`Помилка Telegram-бота: ${describeError(error, env.token)}`));

    bot.use(async (ctx, next) => {
      // Бота додали, видалили чи змінили йому права: адаптеру груп, до будь-якої перевірки чату.
      const owner = isOwnerUser(ctx.from, env.chatId);
      if (ctx.myChatMember) {
        if (owner && ctx.from) this._profiles.touch(telegramClaimant(ctx.from));
        return this._groups.onMyChatMember(ctx.myChatMember);
      }
      const message = ctx.message;
      const access = this._access(env, ctx.chat, ctx.from, message, ctx.callbackQuery !== undefined);
      const text = message && 'text' in message ? message.text : undefined;
      const ownerStart = owner && text !== undefined && /^\/start(?:@\w+)?$/i.test(text.trim());
      if (access === 'pair' || (access === 'handle' && !ownerStart && ctx.chat?.type === 'private'
        && text !== undefined && this._pair.isPairMessage(ctx.chat.id, text))) {
        try {
          await this._pair.handle(ctx, owner);
        } catch {
          this._logger.error('Не вдалося обробити сполучення в Telegram');
          await ctx.reply(BOT_TEXTS.commandFailed).catch(() => undefined);
        }
        return;
      }
      if ((access === 'handle' || access === 'topicService') && owner && ctx.from) this._profiles.touch(telegramClaimant(ctx.from));
      if (access === 'handle') return next();
      if (access === 'topicService' && message) this._groups.onServiceMessage(message);
      // Чужа кнопка (не власник або не наш чат): коротка відмова, але не на кожне натискання; чужому повідомленню — тиша.
      if (access === 'refuse' && this._refusals.allow(ctx.from?.id)) await ctx.answerCbQuery(BOT_TEXTS.unavailable).catch(() => undefined);
    });

    const help = (ctx: Context) => {
      const namespaces = this._namespacesFor(ctx);
      return this._safe(ctx, env, () => ctx.reply(buildHelpText(namespaces), { reply_markup: buildStartKeyboard(namespaces) }));
    };
    bot.start((ctx) => this._safe(ctx, env, () => this._home(ctx)));
    bot.help(help);

    // Команди реєструються всі: перемикач у модулі Telegram перевіряється на кожному виклику, без перезапуску polling-у.
    for (const { namespace: { namespace, command, privateChat }, moduleId, places } of this._commands()) {
      if (!command) continue;
      bot.command(command, (ctx) => {
        if (privateChat && !isOwnerChat(ctx.chat, ctx.from, env.chatId)) return;
        if (!this._commandAllowed(ctx, moduleId, places)) return;
        if (!this._isEnabled(namespace)) return this._deny(() => ctx.reply(BOT_TEXTS.disabled));
        return this._safe(ctx, env, () => this._replyMenu(ctx, namespace));
      });
    }

    bot.action(/^(?:home$|(?:nav|do|act|menu):)/, (ctx) => {
      const callback = decodeCallback(ctx.match.input);
      if (!callback) return ctx.answerCbQuery(BOT_TEXTS.unknown);
      if (callback.kind === 'home') {
        return this._safe(ctx, env, async () => {
          await ctx.answerCbQuery();
          await this._home(ctx);
        });
      }
      const namespace = this._modules.botNamespaces().find((ns) => ns.namespace === callback.module);
      if (!namespace) return ctx.answerCbQuery(BOT_TEXTS.unknown);
      if (namespace.privateChat && !isOwnerChat(ctx.chat, ctx.from, env.chatId)) return ctx.answerCbQuery(BOT_TEXTS.unavailable);
      const entries = this._commands().filter((entry) => entry.namespace.namespace === callback.module);
      if (!entries.some(({ moduleId, places }) => this._commandAllowed(ctx, moduleId, places))) {
        return ctx.answerCbQuery(BOT_TEXTS.unavailable);
      }
      if (!this._isEnabled(callback.module)) return this._deny(() => ctx.answerCbQuery(BOT_TEXTS.disabled));
      return this._safe(ctx, env, async () => {
        if (callback.kind === 'nav') {
          await ctx.answerCbQuery();
          await this._editMenu(ctx, callback.module, callback.screen, callback.params);
          return;
        }
        await ctx.answerCbQuery(BOT_TEXTS.answerDone);
        // Кнопку натиснули в групі: дія знає про це (`@BotVia`), адмін-дії звідти відмовляють.
        const via: BotViaInfo = ctx.chat && ctx.chat.type !== 'private' ? { group: String(ctx.chat.id) } : {};
        await this._dispatch(callback.module, callback.action, callback.params, via);
        // Mac застосовує дію і шле новий стан: чекаємо його, щоб екран показав результат.
        await delay(MENU_REFRESH_MS);
        // Рядок з часом над меню: текст щоразу інший, тож редагування проходить і тоді, коли стан не змінився.
        await this._editMenu(ctx, callback.module, callback.screen, callback.params, `✅ ${BOT_TEXTS.doneNote} · ${formatClockSeconds(new Date())}`);
      });
    });
  }

  private _commands() {
    return manifestBotCommands(this._moduleRef, this._modules.botNamespaces());
  }

  private _commandAllowed(ctx: Context, moduleId: string, places: MessagingPlace[] | undefined): boolean {
    if (!places) return true;
    if (ctx.chat?.type === 'private') return places.includes('chat');
    const message = ctx.message ?? ctx.callbackQuery?.message;
    const threadId = message && 'is_topic_message' in message && message.is_topic_message
      ? message.message_thread_id
      : undefined;
    return places.includes('topic') && this._groups.isCommandTopic(moduleId, threadId);
  }

  /** Групове меню спільне для всіх топіків. Команди лише для топіків показуємо в меню відповідної теми. */
  private _namespaces(place: MessagingPlace = 'chat'): BotNamespace[] {
    return this._commands()
      .filter(({ namespace, places }) => this._isEnabled(namespace.namespace)
        && (place === 'chat' || !namespace.privateChat)
        && (!places || (places.includes('chat') && places.includes(place))))
      .map(({ namespace }) => namespace);
  }

  private _namespacesFor(ctx: Context): BotNamespace[] {
    return this._commands()
      .filter(({ namespace, moduleId, places }) => this._isEnabled(namespace.namespace)
        && (ctx.chat?.type === 'private' || !namespace.privateChat)
        && this._commandAllowed(ctx, moduleId, places))
      .map(({ namespace }) => namespace);
  }

  private _isEnabled(namespace: string): boolean {
    return this._modules.context('telegram').setting<boolean>(telegramCommandSettingKey(namespace));
  }

  private _count(event: string) {
    this._stats.increment({ namespace: TELEGRAM_EVENTS_STAT_NS, metrics: { [event]: { count: 1 } } });
  }

  /** Модуль вимкнено для Telegram: відповідаємо коротко й рахуємо відмову. У журнал бота не йде, бо до бота виклик не дійшов. */
  private async _deny(answer: () => Promise<unknown>) {
    this._count(TELEGRAM_METRICS.denied);
    try {
      await answer();
    } catch {
      // Відповідь на вимкнену команду не критична.
    }
  }

  private async _replyMenu(ctx: Context, namespace: string) {
    const menu = await this._menu(namespace, '');
    return ctx.reply(menu.text, { parse_mode: 'HTML', reply_markup: buildMenuKeyboard(namespace, '', menu) });
  }

  private async _home(ctx: Context) {
    const namespaces = this._namespacesFor(ctx)
      .filter((ns) => this._modules.hasBotRootScreen(ns.namespace));
    const webUrl = ctx.chat?.type === 'private' ? this._config.webUrl : null;
    await showMenu(ctx, this._lastMessage, BOT_TEXTS.home, buildHomeKeyboard(namespaces, webUrl));
  }

  private async _editMenu(ctx: Context, namespace: string, screen: string, params?: Record<string, string>, note?: string) {
    const menu = await this._menu(namespace, screen, params);
    await showMenu(ctx, this._lastMessage, note ? `${note}\n\n${menu.text}` : menu.text, buildMenuKeyboard(namespace, screen, menu));
  }

  /** Namespace без жодного `@BotScreen` усе одно відповідає: порожнім екраном з «Оновити». */
  private async _menu(namespace: string, screen: string, params?: Record<string, string>): Promise<BotMenu> {
    return (await this._modules.screen(namespace, screen, 'telegram', params)) ?? { text: BOT_TEXTS.unknown, buttons: [] };
  }

  private _dispatch(module: string, name: string, params: Record<string, string> | undefined, via: BotViaInfo) {
    return this._modules.dispatch({ type: 'action', action: { module, name, params } }, 'telegram', via);
  }

  /**
   * Виконує команду чи кнопку; помилку показує в чаті. Журнал пише ModulesService. Відповіді (`ctx.reply`) у групі
   * йдуть у той самий топік, звідки прийшла команда чи кнопка: Telegraf сам додає `message_thread_id` повідомлення теми.
   */
  private async _safe(ctx: Context, env: TelegramEnv, run: () => Promise<unknown>) {
    try {
      await run();
    } catch (error) {
      if (error instanceof AppException) {
        await ctx.reply(`⚠️ ${error.message}`);
        return;
      }
      this._logger.error(`Команда Telegram не виконалась: ${describeError(error, env.token)}`);
      await ctx.reply(`⚠️ ${BOT_TEXTS.commandFailed}`);
    }
  }
}
