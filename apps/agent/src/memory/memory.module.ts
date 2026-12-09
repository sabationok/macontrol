import { Global, Module } from '@nestjs/common';
import { AppStateModule } from '../app-state';
import { SettingsModule } from '../settings/settings.module';
import { MemoryEventsRepository } from './repositories/memory-events.repository';
import { MemoryService } from './services/memory';

@Global()
@Module({
  imports: [SettingsModule, AppStateModule],
  providers: [
    MemoryEventsRepository,
    MemoryService,
  ],
  exports: [MemoryService],
})
export class MemoryModule {}
