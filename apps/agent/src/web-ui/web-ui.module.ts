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
import { WebUiView } from './web-ui.view';

/** Модуль «Web UI» зі своїми сторінками і діями. */
@Module({
  imports: [BotModule, DevicesModule, WebAuthModule, SecurityModule, TelegramGroupsProviderModule],
  providers: [WebUiView, WebUiBot, WebAuthEventsListener, WebUiAddressesService, WebUiPinService],
  exports: [WebUiView, WebUiAddressesService],
})
export class WebUiModule {}
