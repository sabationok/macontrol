import { Global, Module } from '@nestjs/common';
import { AppStateModule } from '../app-state';
import { SettingsModule } from '../settings/settings.module';
import { MemoryEventsRepository } from './repositories/memory-events.repository';
import { MemoryListener, MemoryService } from './services/memory';

@Global()
@Module({
  imports: [SettingsModule, AppStateModule],
  providers: [
    MemoryEventsRepository,
    MemoryService,
    MemoryListener,
  ],
  exports: [MemoryService],
})
export class MemoryModule {}
