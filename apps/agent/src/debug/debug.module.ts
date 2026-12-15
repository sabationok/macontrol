import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { BotModule } from '../bot';
import { DebugBot } from './debug.bot';
import { DebugMacModule } from './debug.mac-module';
import { DebugHttpInterceptor } from './interceptors/debug-http.interceptor';
import { DebugRecordsRepository } from './repositories/debug-records.repository';
import { DebugSessionsRepository } from './repositories/debug-sessions.repository';
import { DebugRecorderService } from './services/debug-recorder.service';
import { DebugSessionsService } from './services/debug-sessions.service';

/**
 * Debug: сесії й журнал (global, щоб рекордер каналу — HTTP, потік, сокет, воркер, бот, webhooxy — брав його без
 * імпортів і циклів), сторінки й дії модуля. Залежить лише від БД і бота.
 */
@Global()
@Module({
  imports: [BotModule],
  providers: [
    DebugSessionsRepository,
    DebugRecordsRepository,
    DebugSessionsService,
    DebugRecorderService,
    DebugMacModule,
    DebugBot,
    { provide: APP_INTERCEPTOR, useClass: DebugHttpInterceptor },
  ],
  exports: [DebugRecorderService, DebugSessionsService, DebugMacModule],
})
export class DebugModule {}
