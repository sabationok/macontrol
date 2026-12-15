import { Module } from '@nestjs/common';
import { DevicesModule } from '../devices/devices.module';
import { WebAuthModule } from '../web-auth/web-auth.module';
import { RelayEventsListener } from './listeners/relay-events.listener';
import { WebhooxyConnectionProvider } from './services/webhooxy-connection.provider';
import { RelayHostService } from './services/relay-host';
import { RelayRequestService } from './services/relay-request';
import { RelayHostListener } from './services/relay-host/relay-host.listener';

/** Webhooxy: host relay і його сповіщення. ModulesModule, RelayStateModule і реєстри глобальні. */
@Module({ imports: [DevicesModule, WebAuthModule], providers: [WebhooxyConnectionProvider, RelayHostService, RelayRequestService, RelayHostListener, RelayEventsListener] })
export class RelayModule {}
