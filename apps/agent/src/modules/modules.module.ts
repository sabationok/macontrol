import { Global, Module } from '@nestjs/common';
import { BotModule } from '../bot';
import { GroupsMacModule } from '../groups/groups.mac-module';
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
import { HAND_LISTED_MODULES } from './hand-listed-modules';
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
import { TelegramMacModule } from '../telegram/telegram.mac-module';
import { RelayBot } from '../relay/relay.bot';
import { RelayView } from '../relay/relay.view';
import { ProximityView } from '../proximity/proximity.view';
import { ProximityService } from '../proximity/services/proximity';
import { TrafficBot, TrafficView } from '../traffic';
import { TrafficService } from '../traffic/services/traffic.service';
import { MemoryBot, MemoryView, MemoryService } from '../memory';
import { TailscaleView } from '../tailscale/tailscale.view';
import { TailscaleService } from '../tailscale/services/tailscale';
import { BotMacModule } from './bot/bot.mac-module';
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
import { WebUiMacModule } from '../web-ui/web-ui.mac-module';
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
import { DebugMacModule } from '../debug';
import { GuardView } from '../guard/guard.view';
import { sortByManifestsOrder } from './constants/module-order';

/** Providers that carry declarations: injected so they exist before the factory reads the index. TODO(cleanup): D2 — goes with the hand list. */
export const DECLARING_PROVIDERS = [
  AwakeView, AwakeService,
  GuardView, MediaView, MacView, SecurityView, ProximityView, ProximityService, TailscaleView, TailscaleService, PermissionsView,
  SleepView, KeepersView, KeepersService, MemoryView, MemoryService, TrafficView, TrafficService, RelayView,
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
    TelegramMacModule,
    BotMacModule,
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
      // Declared modules (the discovery index, read once the declaring providers exist) and the hand-listed ones, in the menu order.
      // GroupsMacModule і бот /groups живуть у GroupsModule (імпорт вище): тут лише місце модуля в списку.
      useFactory: (declared: ModuleDeclarationsService, ...rest: unknown[]): ModuleManifest[] =>
        sortByManifestsOrder([...declared.modules(), ...(rest.slice(DECLARING_PROVIDERS.length) as ModuleManifest[])]),
      inject: [ModuleDeclarationsService, ...DECLARING_PROVIDERS, ...HAND_LISTED_MODULES],
    },
  ],
  exports: [ModulesService, LayoutUpdatesService, LiveChartsService, DataRegistryService, DataWatchService],
})
export class ModulesModule {}
