import { GroupsMacModule } from '../groups/groups.mac-module';
import { MacStateMacModule } from './mac/mac.mac-module';
import { MediaMacModule } from './media/media.mac-module';
import { KeepersMacModule } from './keepers/keepers.mac-module';
import { SleepMacModule } from './sleep/sleep.mac-module';
import { BotMacModule } from './bot/bot.mac-module';
import { TelegramMacModule } from '../telegram/telegram.mac-module';
import { RelayMacModule } from '../relay/relay.mac-module';
import { ProximityMacModule } from '../proximity/proximity.mac-module';
import { TrafficMacModule } from '../traffic';
import { MemoryMacModule } from '../memory';
import { TailscaleMacModule } from '../tailscale/tailscale.mac-module';
import { PermissionsMacModule } from '../mac-permissions/permissions.mac-module';
import { SecurityMacModule } from '../security/security.mac-module';
import { WebUiMacModule } from '../web-ui/web-ui.mac-module';
import { DebugMacModule } from '../debug';
import { GuardMacModule } from '../guard/guard.mac-module';

/**
 * Modules that are not declared by role yet, in the menu order. The declared ones (`@UiModule`) come first in `MODULE_MANIFESTS`.
 * TODO(cleanup): D2 — remove when every module declares by role.
 */
export const HAND_LISTED_MODULES = [
  SleepMacModule, KeepersMacModule, MediaMacModule, MacStateMacModule, TelegramMacModule, GroupsMacModule, BotMacModule, WebUiMacModule,
  RelayMacModule, TailscaleMacModule, ProximityMacModule, TrafficMacModule, MemoryMacModule, PermissionsMacModule, SecurityMacModule, DebugMacModule, GuardMacModule,
];
