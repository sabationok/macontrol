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
import { AwakeMacModule } from './awake/awake.mac-module';
import { AwakeSessionListener } from './awake/listeners/awake-session.listener';
import { MacBot } from './mac/mac.bot';
import { MacStateMacModule } from './mac/mac.mac-module';
import { MediaBot } from './media/media.bot';
import { MediaMacModule } from './media/media.mac-module';
import { SleepBot } from './sleep/sleep.bot';
import { KeepersMacModule } from './keepers/keepers.mac-module';
import { KeepersBot } from './keepers/keepers.bot';
import { SleepMacModule } from './sleep/sleep.mac-module';
import { TelegramMacModule } from '../telegram/telegram.mac-module';
import { RelayBot } from '../relay/relay.bot';
import { RelayMacModule } from '../relay/relay.mac-module';
import { ProximityMacModule } from '../proximity/proximity.mac-module';
import { TrafficBot, TrafficMacModule } from '../traffic';
import { MemoryBot, MemoryMacModule } from '../memory';
import { TailscaleMacModule } from '../tailscale/tailscale.mac-module';
import { BotMacModule } from './bot/bot.mac-module';
import { BotEventsListener } from './bot/listeners/bot-events.listener';
import { BotJournalListener } from './bot/listeners/bot-journal.listener';
import { SleepTimerEventsListener } from './sleep/listeners/sleep-timer-events.listener';
import { PermissionsTreeListener } from '../mac-permissions/listeners/permissions-tree.listener';
import { MacPermissionsModule } from '../mac-permissions/mac-permissions.module';
import { PermissionsMacModule } from '../mac-permissions/permissions.mac-module';
import { SecurityTreeListener } from '../security/listeners/security-tree.listener';
import { SecurityMacModule } from '../security/security.mac-module';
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
import { MAC_MODULES, type MacModule } from './types/mac-module';
import { DebugMacModule } from '../debug';
import { GuardMacModule } from '../guard/guard.mac-module';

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
    AwakeMacModule,
    SleepMacModule,
    KeepersMacModule,
    PermissionsTreeListener,
    SecurityTreeListener,
    WebUiTreeListener,
    MediaMacModule,
    MacStateMacModule,
    TelegramMacModule,
    BotMacModule,
    BotJournalListener,
    BotEventsListener,
    SleepTimerEventsListener,
    RelayMacModule,
    ProximityMacModule,
    TrafficMacModule,
    MemoryMacModule,
    TailscaleMacModule,
    GuardMacModule,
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
      provide: MAC_MODULES,
      useFactory: (...modules: MacModule[]) => modules,
      // GroupsMacModule і бот /groups живуть у GroupsModule (імпорт вище): тут лише місце модуля в списку.
      inject: [AwakeMacModule, SleepMacModule, KeepersMacModule, MediaMacModule, MacStateMacModule, TelegramMacModule, GroupsMacModule, BotMacModule, WebUiMacModule, RelayMacModule, TailscaleMacModule, ProximityMacModule, TrafficMacModule, MemoryMacModule, PermissionsMacModule, SecurityMacModule, DebugMacModule, GuardMacModule],
    },
  ],
  exports: [ModulesService, LayoutUpdatesService, LiveChartsService, DataRegistryService, DataWatchService],
})
export class ModulesModule {}
