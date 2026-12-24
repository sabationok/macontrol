import { Global, Module } from '@nestjs/common';
import { DevicesModule } from '../devices/devices.module';
import { TailscaleView } from './tailscale.view';
import { TailscaleEventsListener } from './listeners/tailscale-events.listener';
import { TailscaleConnectionProvider } from './services/tailscale-connection.provider';
import { TailscaleListener, TailscaleService } from './services/tailscale';

/** Tailscale: стан tailnet, `tailscale serve` і його сповіщення. Глобальний: його читають гард, пристрої і модуль MaControl. */
@Global()
@Module({ imports: [DevicesModule], providers: [TailscaleConnectionProvider, TailscaleService, TailscaleListener, TailscaleEventsListener, TailscaleView], exports: [TailscaleService, TailscaleView] })
export class TailscaleModule {}
