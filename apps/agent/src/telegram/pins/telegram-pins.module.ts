import { Module } from '@nestjs/common';
import { TelegramGroupsProviderModule } from '../groups/telegram-groups-provider.module';
import { TelegramPinsRepository } from './repositories/telegram-pins.repository';
import { TelegramPinsService } from './services/telegram-pins.service';

/**
 * Закріплені повідомлення бота. Імпортує лише клієнт Bot API (без бота й модулів), тож його бере модуль, що володіє
 * змістом (Web UI — адреси), без циклу.
 */
@Module({
  imports: [TelegramGroupsProviderModule],
  providers: [TelegramPinsRepository, TelegramPinsService],
  exports: [TelegramPinsService],
})
export class TelegramPinsModule {}
