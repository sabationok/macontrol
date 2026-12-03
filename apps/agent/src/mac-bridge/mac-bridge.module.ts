import { Global, Module } from '@nestjs/common';
import { MacController } from './mac.controller';
import { MacWorkerService } from '../mac-worker/mac-worker.service';
import { OwnerAuthService } from '../mac-worker/services/owner-auth.service';
import { MacAppChannelService } from './services/mac-app-channel.service';
import { MacBridgeService } from './services/mac-bridge.service';

@Global()
@Module({ controllers: [MacController], providers: [MacBridgeService, MacWorkerService, MacAppChannelService, OwnerAuthService], exports: [MacBridgeService, MacWorkerService, OwnerAuthService] })
export class MacBridgeModule {}
