import { Module } from '@nestjs/common';
import { LoginFailuresRepository } from './repositories/login-failures.repository';
import { WebSessionsRepository } from './repositories/web-sessions.repository';
import { SettingsModule } from '../settings/settings.module';
import { DashboardPasswordService } from './services/dashboard-password.service';
import { EntryLoginSettingsService } from './services/entry-login-settings.service';
import { WebSessionsService } from './services/web-sessions.service';
import { WebAuthController } from './web-auth.controller';
import { DevicesRepository } from '../devices/repositories/devices.repository';

/** Вебсесії Web UI (SQLite) і пароль. Не `sessions`: `agent/src/sessions` — сесії Mac для статистики. */
@Module({
  imports: [SettingsModule],
  controllers: [WebAuthController],
  // DevicesRepository — лише читання перевизначень «Сесії» пристрою (таблиця пристроїв, FK з вебсесій).
  providers: [WebSessionsRepository, DevicesRepository, LoginFailuresRepository, WebSessionsService, DashboardPasswordService, EntryLoginSettingsService],
  exports: [WebSessionsService, DashboardPasswordService, EntryLoginSettingsService],
})
export class WebAuthModule {}
