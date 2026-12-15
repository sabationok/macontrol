import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DevicesModule } from '../devices/devices.module';
import { WebAuthModule } from '../web-auth/web-auth.module';
import { AuthGuard } from './auth.guard';
import { ControlGuard } from './control.guard';
import { PreviewGuard } from './preview.guard';
import { AgentToken } from './strategies/agent-token';
import { LocalStrategy } from './strategies/local.strategy';
import { TailscaleStrategy } from './strategies/tailscale.strategy';

/** Guard з реєстром стратегій каналів (local, tailscale) на всі роути; за ним — guard «лише перегляд» (пристрій без керування) і guard прев'ю (лише читання). */
@Module({
  imports: [DevicesModule, WebAuthModule],
  providers: [AgentToken, LocalStrategy, TailscaleStrategy, { provide: APP_GUARD, useClass: AuthGuard }, { provide: APP_GUARD, useClass: ControlGuard }, { provide: APP_GUARD, useClass: PreviewGuard }],
})
export class AuthModule {}
