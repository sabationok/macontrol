import { Global, Module } from '@nestjs/common';
import { ModuleEventsService } from './module-events.service';

/** In-process events published by feature modules. */
@Global()
@Module({
  providers: [ModuleEventsService],
  exports: [ModuleEventsService],
})
export class ModuleEventsModule {}
