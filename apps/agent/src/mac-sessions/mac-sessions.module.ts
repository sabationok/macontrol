import { MODULE_SESSIONS } from '../modules/types/module-sessions-port';
import { Module } from '@nestjs/common';
import { MacPermissionsModule } from '../mac-permissions/mac-permissions.module';
import { SettingsModule } from '../settings/settings.module';
import { GuardSeenEventsRepository } from '../guard/repositories/guard-seen-events.repository';
import { GuardSeenEventsService } from '../guard/services/guard-seen-events.service';
import { MacSessionsService } from './mac-sessions.service';

/** Сесії Awake і Sleeper, які веде сам сервер (режим standalone). */
@Module({ imports: [SettingsModule, MacPermissionsModule], providers: [GuardSeenEventsRepository, GuardSeenEventsService, MacSessionsService, { provide: MODULE_SESSIONS, useExisting: MacSessionsService }] })
export class MacSessionsModule {}
