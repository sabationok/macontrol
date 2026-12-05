import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { RequestStatsMiddleware } from './middleware/request-stats.middleware';
import { ServerChartsListener, ServerChartsService } from './services/server-charts';
import { ServerInfoService } from './services/server-info';

/** Стан інстансу сервера (гілка `server` AppState), лічильники запитів, заміри процесу і їхні графіки. */
@Module({ imports: [SettingsModule], providers: [ServerInfoService, ServerChartsService, ServerChartsListener], exports: [ServerInfoService] })
export class ServerInfoModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestStatsMiddleware).forRoutes('*path');
  }
}
