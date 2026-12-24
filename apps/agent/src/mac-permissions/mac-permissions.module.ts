import { Module } from '@nestjs/common';
import { BotModule } from '../bot';
import { SettingsModule } from '../settings/settings.module';
import { MacPermissionsService } from './mac-permissions.service';
import { PermissionsBot } from './permissions.bot';
import { PermissionsView } from './permissions.view';

/** Дозволи, якими володіє сервер: системні (через воркер) і перемикачі модулів, зі сторінкою «Дозволи». */
@Module({
  imports: [SettingsModule, BotModule],
  providers: [MacPermissionsService, PermissionsView, PermissionsBot],
  exports: [MacPermissionsService, PermissionsView],
})
export class MacPermissionsModule {}
