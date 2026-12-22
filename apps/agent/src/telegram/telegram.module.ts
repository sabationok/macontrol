import { Module } from '@nestjs/common';
import { DevicesModule } from '../devices';
import { GroupsModule } from '../groups';
import { TelegramGroupsProviderModule } from './groups';
import { TelegramGroupDeliveryService } from './groups/telegram-group-delivery.service';
import { TelegramGroupsListener } from './groups/telegram-groups.listener';
import { WebUiPinListener } from './listeners/web-ui-pin.listener';
import { TelegramPinsModule } from './pins';
import { TelegramStateListener } from './listeners/telegram-state.listener';
import { BotCommandsService } from './services/bot-commands';
import { TelegramBotListener, TelegramBotService, TelegramNotificationsListener } from './services/telegram-bot';
import { TelegramLastMessageService } from './services/telegram-last-message.service';
import { TelegramPairService } from './services/telegram-pair';
import { TelegramProfilesBot } from './telegram-profiles.bot';
import { TelegramBot } from './telegram.bot';

/** Telegram-бот MaControl: транспорт у нашого бота і доставка сповіщень з реєстру. Перемикачі — TelegramMacModule. */
@Module({
  // Ядро груп (прив'язка, топіки, адресати) і конектор груп із клієнтом Bot API; жоден із них не імпортує цей модуль.
  imports: [DevicesModule, GroupsModule, TelegramGroupsProviderModule, TelegramPinsModule],
  providers: [
    BotCommandsService,
    TelegramBotService,
    TelegramLastMessageService,
    TelegramPairService,
    TelegramProfilesBot,
    TelegramBotListener,
    TelegramNotificationsListener,
    TelegramStateListener,
    WebUiPinListener,
    TelegramBot,
    TelegramGroupsListener,
    TelegramGroupDeliveryService,
  ],
})
export class TelegramModule {}
