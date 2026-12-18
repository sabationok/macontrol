import { Module } from '@nestjs/common';
import { ChannelModule } from '../channel';
import { LoginFailuresRepository } from './repositories/login-failures.repository';
import { WebSessionsRepository } from './repositories/web-sessions.repository';
import { SecurityModule } from '../security/security.module';
import { SettingsModule } from '../settings/settings.module';
import { DashboardPasswordService } from './services/dashboard-password.service';
import { EntryLoginSettingsService } from './services/entry-login-settings.service';
import { SignInChallengesService } from './services/sign-in-challenges.service';
import { WebSessionsService } from './services/web-sessions.service';
import { WebAuthController } from './web-auth.controller';
import { DevicesRepository } from '../devices/repositories/devices.repository';

/** Вебсесії Web UI (SQLite) і вхід підписом. Не `sessions`: `agent/src/sessions` — сесії Mac для статистики. */
@Module({
  imports: [SettingsModule, ChannelModule, SecurityModule],
  controllers: [WebAuthController],
  // DevicesRepository — лише читання перевизначень «Сесії» пристрою (таблиця пристроїв, FK з вебсесій).
  providers: [WebSessionsRepository, DevicesRepository, LoginFailuresRepository, WebSessionsService, DashboardPasswordService, EntryLoginSettingsService, SignInChallengesService],
  exports: [WebSessionsService, DashboardPasswordService, EntryLoginSettingsService],
})
export class WebAuthModule {}
