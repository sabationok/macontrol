import { Global, Module } from '@nestjs/common';
import { TransportsService } from './transports.service';
import { WebTransportNode } from './web-transport.node';

@Global()
@Module({ providers: [TransportsService, WebTransportNode], exports: [TransportsService] })
export class TransportsModule {}
