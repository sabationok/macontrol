import { Global, Module } from '@nestjs/common';
import { BotModule } from '../bot';
import { TelegramGroupsProviderModule } from '../telegram/groups';
import { GroupsModule } from '../groups/groups.module';
import { DevicesModule } from '../devices/devices.module';
import { WebAuthModule } from '../web-auth/web-auth.module';
import { LogsModule } from '../logs/logs.module';
import { SessionsModule } from '../sessions/sessions.module';
import { SleepTimersModule } from '../sleep-timers/sleep-timers.module';
import { SettingsModule } from '../settings/settings.module';
import { AwakeBot } from './awake/awake.bot';
import { AwakeService } from './awake/awake.service';
import { AwakeView } from './awake/awake.view';
import { ModuleDeclarationsService } from './declarations';
import { AwakeSessionListener } from './awake/listeners/awake-session.listener';
import { MacBot } from './mac/mac.bot';
import { MacView } from './mac/mac.view';
import { MediaBot } from './media/media.bot';
import { MediaView } from './media/media.view';
import { SleepBot } from './sleep/sleep.bot';
import { KeepersView } from './keepers/keepers.view';
import { KeepersService } from './keepers/keepers.service';
import { KeepersBot } from './keepers/keepers.bot';
import { SleepView } from './sleep/sleep.view';
import { TelegramView } from '../telegram/telegram.view';
import { BotView } from './bot/bot.view';
import { GroupsView } from '../groups/groups.view';
import { GroupsSettingsService } from '../groups/groups-settings.service';
import { WebUiView } from '../web-ui/web-ui.view';
import { DebugView } from '../debug/debug.view';
import { RelayBot } from '../relay/relay.bot';
import { RelayView } from '../relay/relay.view';
import { ProximityView } from '../proximity/proximity.view';
import { ProximityService } from '../proximity/services/proximity';
import { TrafficBot, TrafficView } from '../traffic';
import { TrafficService } from '../traffic/services/traffic.service';
import { MemoryBot, MemoryView, MemoryService } from '../memory';
import { TailscaleView } from '../tailscale/tailscale.view';
import { TailscaleService } from '../tailscale/services/tailscale';
import { BotEventsListener } from './bot/listeners/bot-events.listener';
import { BotJournalListener } from './bot/listeners/bot-journal.listener';
import { SleepTimerEventsListener } from './sleep/listeners/sleep-timer-events.listener';
import { PermissionsTreeListener } from '../mac-permissions/listeners/permissions-tree.listener';
import { MacPermissionsModule } from '../mac-permissions/mac-permissions.module';
import { PermissionsView } from '../mac-permissions/permissions.view';
import { SecurityTreeListener } from '../security/listeners/security-tree.listener';
import { SecurityView } from '../security/security.view';
import { SecurityModule } from '../security/security.module';
import { WebUiTreeListener } from '../web-ui/listeners/web-ui-tree.listener';
import { WebUiModule } from '../web-ui/web-ui.module';
import { ModulesService } from './modules.service';
import { ModuleOrderService } from './services/module-order.service';
import { ModuleOrderRepository } from './repositories/module-order.repository';
import { AgentBot } from './bot/agent.bot';
import { DataController } from './data.controller';
import { DataRegistryService } from './data-registry.service';
import { DataWatchService } from './data-watch.service';
import { LayoutUpdatesService } from './layout-updates.service';
import { LiveChartsService } from './live-charts.service';
import { MacUiListener } from './mac-ui.listener';
import { UiController } from './ui.controller';
import { MODULE_MANIFESTS, type ModuleManifest } from './types/module-manifest';
import { GuardView } from '../guard/guard.view';
import { sortByManifestsOrder } from './constants/module-order';

/** Providers that carry declarations (a `@UiModule` view, a service with `@Settings` and the like): injected so Nest creates them before the factory reads the discovery index. */
export const DECLARING_PROVIDERS = [
  AwakeView, AwakeService,
  GuardView, MediaView, MacView, SecurityView, ProximityView, ProximityService, TailscaleView, TailscaleService, PermissionsView,
  SleepView, KeepersView, KeepersService, MemoryView, MemoryService, TrafficView, TrafficService, RelayView,
  TelegramView, GroupsView, GroupsSettingsService, BotView, WebUiView, DebugView,
];

@Global()
@Module({
  imports: [BotModule, SettingsModule, SessionsModule, SleepTimersModule, LogsModule, GroupsModule, TelegramGroupsProviderModule, MacPermissionsModule, SecurityModule, WebUiModule, DevicesModule, WebAuthModule],
  controllers: [UiController, DataController],
  providers: [
    ModulesService,
    ModuleOrderRepository,
    ModuleOrderService,
    LiveChartsService,
    LayoutUpdatesService,
    DataRegistryService,
    DataWatchService,
    MacUiListener,
    AwakeSessionListener,
    AwakeView,
    AwakeService,
    ModuleDeclarationsService,
    SleepView,
    KeepersView,
    PermissionsTreeListener,
    SecurityTreeListener,
    WebUiTreeListener,
    MediaView,
    MacView,
    TelegramView,
    BotView,
    BotJournalListener,
    BotEventsListener,
    SleepTimerEventsListener,
    RelayView,
    TrafficView,
    MemoryView,
    GuardView,
    // Дії й екрани модулів: @Bot(MACONTROL_BOT, { namespace }). Порядок — порядок команд у Telegram.
    AwakeBot,
    SleepBot,
    MediaBot,
    MacBot,
    RelayBot,
    AgentBot,
    TrafficBot,
    MemoryBot,
    KeepersBot,
    {
      provide: MODULE_MANIFESTS,
      // Declared modules (the discovery index, read once the declaring providers exist), in the menu order.
      useFactory: (declared: ModuleDeclarationsService): ModuleManifest[] => sortByManifestsOrder(declared.modules()),
      inject: [ModuleDeclarationsService, ...DECLARING_PROVIDERS],
    },
  ],
  exports: [ModulesService, LayoutUpdatesService, LiveChartsService, DataRegistryService, DataWatchService],
})
export class ModulesModule {}
