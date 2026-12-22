import { GroupsMacModule } from '../groups/groups.mac-module';
import { BotMacModule } from './bot/bot.mac-module';
import { TelegramMacModule } from '../telegram/telegram.mac-module';
import { WebUiMacModule } from '../web-ui/web-ui.mac-module';
import { DebugMacModule } from '../debug';

/**
 * Modules that are not declared by role yet, in the menu order. The declared ones (`@UiModule`) come first in `MODULE_MANIFESTS`.
 * TODO(cleanup): D2 — remove when every module declares by role.
 */
export const HAND_LISTED_MODULES = [TelegramMacModule, GroupsMacModule, BotMacModule, WebUiMacModule, DebugMacModule];
