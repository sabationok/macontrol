import { Module } from '@nestjs/common';
import { ChannelModule } from '../channel';
import { LoginFailuresRepository } from './repositories/login-failures.repository';
import { WebSessionsRepository } from './repositories/web-sessions.repository';
import { DashboardPasswordService } from './services/dashboard-password.service';
import { SignInChallengesService } from './services/sign-in-challenges.service';
import { WebSessionsService } from './services/web-sessions.service';
import { WebAuthController } from './web-auth.controller';

/** Вебсесії Web UI (SQLite) і вхід підписом. Не `sessions`: `agent/src/sessions` — сесії Mac для статистики. */
@Module({
  imports: [ChannelModule],
  controllers: [WebAuthController],
  providers: [WebSessionsRepository, LoginFailuresRepository, WebSessionsService, DashboardPasswordService, SignInChallengesService],
  exports: [WebSessionsService, DashboardPasswordService],
})
export class WebAuthModule {}
