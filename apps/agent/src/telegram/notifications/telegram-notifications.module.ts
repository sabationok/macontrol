import { Global, Module } from '@nestjs/common';
import { SettingsModule } from '../../settings/settings.module';
import { TelegramNoticeSentRepository } from './repositories/telegram-notice-sent.repository';
import { TelegramNoticeDedupeService } from './services/telegram-notice-dedupe.service';
import { TelegramNotificationsService } from './telegram-notifications.service';

@Global()
@Module({
  imports: [SettingsModule],
  providers: [TelegramNotificationsService, TelegramNoticeSentRepository, TelegramNoticeDedupeService],
  exports: [TelegramNotificationsService, TelegramNoticeDedupeService],
})
export class TelegramNotificationsModule {}
