import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ChannelModule } from '../channel';
import { DevicesModule } from '../devices/devices.module';
import { WebAuthModule } from '../web-auth/web-auth.module';
import { AuthGuard } from './auth.guard';
import { ControlGuard } from './control.guard';
import { PreviewGuard } from './preview.guard';
import { ProtectionGuard } from './protection.guard';
import { AgentToken } from './strategies/agent-token';
import { LocalStrategy } from './strategies/local.strategy';
import { TailscaleStrategy } from './strategies/tailscale.strategy';

/** Guard з реєстром стратегій каналів (local, tailscale) на всі роути; за ним — захист LAN-запитів (підпис / шифр), guard «лише перегляд» (пристрій без керування) і guard прев'ю (лише читання). */
@Module({
  imports: [ChannelModule, DevicesModule, WebAuthModule],
  providers: [AgentToken, LocalStrategy, TailscaleStrategy, { provide: APP_GUARD, useClass: AuthGuard }, { provide: APP_GUARD, useClass: ProtectionGuard }, { provide: APP_GUARD, useClass: ControlGuard }, { provide: APP_GUARD, useClass: PreviewGuard }],
})
export class AuthModule {}
