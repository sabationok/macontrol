import { Injectable } from '@nestjs/common';
import type { GroupProviderManifest, SettingValue, UiPage } from '@macontrol/contracts';
import type { Observable } from 'rxjs';
import { UiModuleView } from '../modules/declarations';
import type { ModuleContext, StatusFields } from '../modules/types/module-manifest';
import { StatsService } from '../stats';
import { TELEGRAM_MANAGER_SECTION, TELEGRAM_PAGE } from '../telegram/constants/telegram-pages';
import { TelegramNotificationsService } from '../telegram/notifications';
import { buildTelegramNotificationsPage } from '../telegram/pages/telegram-notifications-page';
import { GROUPS_PAGE } from './constants/groups-module';
import { GROUPS_UI_NOTIFICATIONS } from './constants/groups-notifications';
import { GROUPS_COMMANDS_KEY } from './constants/groups-settings';
import { GROUPS_UI_STATS } from './constants/groups-stats';
import { GroupsBindingService } from './groups-binding.service';
import { GroupsSettingsService } from './groups-settings.service';
import { GroupsNotifications, GroupsStatus, GroupsUiModule } from './groups.decorators';
import { GroupsService } from './groups.service';
import { capabilityReason } from './helpers/capability-reason';
import { groupTopicRows } from './helpers/group-topic-rows';
import { groupsTopicSettingSource } from './helpers/groups-topic-setting';
import { buildGroupsListPage, groupsListLive } from './pages/groups-list-page';
import { buildGroupsPage, groupsBindingLive } from './pages/groups-page';
import { buildGroupsStatsPage } from './pages/groups-stats-page';
import { buildGroupsTopicsPage, groupsTopicsLive } from './pages/groups-topics-page';
import type { GroupsPageView } from './types/groups-page-view.types';

/**
 * Модуль «Групи» (id `groups`): сповіщення агента MaControl по топіках прив'язаної групи. Ядро нейтральне до провайдера
 * (окремий модуль), а в меню сторінки стоять під своїм провайдером (`parent`), бо група — це група в Telegram.
 * Що вміє конектор, сторінки читають з його маніфесту (`GroupsService.supports`) і нічого не питають у нього по ходу.
 */
@GroupsNotifications(GROUPS_UI_NOTIFICATIONS)
@GroupsUiModule({
  title: 'Групи',
  navigation: false,
  parent: TELEGRAM_PAGE,
  description: 'Сповіщення агента MaControl по топіках групи, в яку ви дозволили публікацію. Зараз — Telegram.',
  icon: { symbol: 'person.3.fill', tone: 'accent' },
})
@Injectable()
export class GroupsView extends UiModuleView {
  override readonly stats = GROUPS_UI_STATS;
  /** Група, запити, права, топіки: зміна в базі груп перезбирає `groups.view`. */
  override readonly liveChanged$: Observable<void>;

  constructor(
    private readonly _groups: GroupsService,
    private readonly _binding: GroupsBindingService,
    private readonly _settings: GroupsSettingsService,
    private readonly _stats: StatsService,
    private readonly _notifications: TelegramNotificationsService,
  ) {
    super();
    this.liveChanged$ = this._groups.changed$;
  }

  /** Сторінки груп у розділі «Менеджер» Telegram. */
  override pages(ctx: ModuleContext): UiPage[] {
    const provider = this._provider();
    return [
      buildGroupsPage(ctx, provider, (capability) => this._groups.supports(provider.id, capability)),
      buildGroupsListPage(),
      buildGroupsTopicsPage(),
      buildTelegramNotificationsPage(ctx, this._notifications.sources(), 'topic'),
      buildGroupsStatsPage(ctx, (namespace, { granularity, from, to }) => this._stats.timeline({ namespace, granularity, from, to })),
    ].map((page) => ({ ...page, module: TELEGRAM_MANAGER_SECTION, parent: page.id === GROUPS_PAGE ? TELEGRAM_PAGE : GROUPS_PAGE }));
  }

  /** `groups.view.*`: група, запити, права, список груп і топіки. */
  override view(ctx: ModuleContext): Record<string, unknown> {
    const view = this._view();
    return {
      ...groupsBindingLive(view),
      list: groupsListLive(view),
      topics: groupsTopicsLive(ctx, view),
    };
  }

  // TODO(cleanup): move to the service that owns the group once GroupsService and GroupsSettingsService can share one.
  @GroupsStatus()
  status(): StatusFields | null {
    const group = this._groups.boundGroup();
    return { group: group?.title ?? null, delivery: this._settings.delivery(), topics: group ? this._groups.topics().length : null };
  }

  /** Незадекларовану конектором можливість увімкнути не можна: її ніхто не викличе. */
  override rejectSetting(key: string, value: SettingValue): string | null {
    if (value !== true) return null;
    const provider = this._provider();
    if (key === GROUPS_COMMANDS_KEY && !this._groups.supports(provider.id, 'commands')) return capabilityReason(provider, 'commands');
    if (groupsTopicSettingSource(key) !== null && !this._groups.supports(provider.id, 'topics')) return capabilityReason(provider, 'topics');
    return null;
  }

  /** Джерелу ввімкнули свій топік: створюємо його одразу, якщо група це дозволяє. Меню команд і файл топіків оновлює конектор. */
  override onSettingChanged(key: string, value: SettingValue) {
    if (groupsTopicSettingSource(key) === null || value !== true) return;
    if (this._groups.topicsBlocker() === null) void this._binding.ensureTopics().catch(() => undefined);
  }

  private _view(): GroupsPageView {
    const group = this._groups.boundGroup();
    const provider = this._provider();
    return {
      group,
      pending: this._groups.pendingGroups(),
      inactive: this._groups.inactiveGroups(),
      topicsBlocker: this._groups.topicsBlocker(),
      provider,
      supports: (capability) => this._groups.supports(provider.id, capability),
      rows: groupTopicRows(this._settings.topicSources().filter((source) => source.declared), this._groups.topics(), (source) => this._settings.topicEnabled(source)),
    };
  }

  /** Конектор прив'язаної групи, а без групи — перший зареєстрований (зараз він один). */
  private _provider(): GroupProviderManifest {
    const group = this._groups.boundGroup();
    return group ? this._groups.requireProvider(group.provider).manifest : this._groups.manifests()[0];
  }
}
