import { Module } from '@nestjs/common';
import { AppStateModule } from '../app-state/app-state.module';
import { UiSyncService } from './services/ui-sync.service';

@Module({ imports: [AppStateModule], providers: [UiSyncService] })
export class PresenceModule {}
