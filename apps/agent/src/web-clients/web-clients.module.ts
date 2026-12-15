import { Module } from '@nestjs/common';
import { ChannelModule } from '../channel';
import { RenderHost } from './hosts/render.host';
import { RunnerHost } from './hosts/runner.host';
import { VercelHost } from './hosts/vercel.host';
import { WebClientsRepository } from './repositories/web-clients.repository';
import { WebClientsService } from './services/web-clients.service';
import { WebHostsRegistry } from './services/web-hosts.registry';
import { WebStoreSealer } from './services/web-store-sealer.service';

@Module({
  imports: [ChannelModule],
  providers: [WebClientsRepository, WebClientsService, WebStoreSealer, WebHostsRegistry, VercelHost, RunnerHost, RenderHost],
  exports: [WebClientsService, WebStoreSealer, WebHostsRegistry],
})
export class WebClientsModule {}
