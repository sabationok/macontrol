import { Module } from '@nestjs/common';
import { AppStateModule } from '../app-state';
import { PresenceListener } from './presence.listener';
import { UiSyncService } from './services/ui-sync.service';

@Module({ imports: [AppStateModule], providers: [UiSyncService, PresenceListener] })
export class PresenceModule {}
