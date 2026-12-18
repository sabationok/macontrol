import { Module } from '@nestjs/common';
import { BotModule } from '../bot';
import { DevicesModule } from '../devices/devices.module';
import { TelegramGroupsProviderModule } from '../telegram/groups/telegram-groups-provider.module';
import { SecurityModule } from '../security/security.module';
import { WebAuthModule } from '../web-auth/web-auth.module';
import { WebAuthEventsListener } from './listeners/web-auth-events.listener';
import { WebUiAddressesService } from './services/web-ui-addresses.service';
import { WebUiPinService } from './services/web-ui-pin.service';
import { WebUiBot } from './web-ui.bot';
import { WebUiMacModule } from './web-ui.mac-module';

/** Модуль «Web UI» зі своїми сторінками і діями. */
@Module({
  imports: [BotModule, DevicesModule, WebAuthModule, SecurityModule, TelegramGroupsProviderModule],
  providers: [WebUiMacModule, WebUiBot, WebAuthEventsListener, WebUiAddressesService, WebUiPinService],
  exports: [WebUiMacModule, WebUiAddressesService],
})
export class WebUiModule {}
