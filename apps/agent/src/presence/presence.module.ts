import { Module } from '@nestjs/common';
import { AppStateModule } from '../app-state';
import { UiSyncService } from './services/ui-sync.service';

@Module({ imports: [AppStateModule], providers: [UiSyncService] })
export class PresenceModule {}
