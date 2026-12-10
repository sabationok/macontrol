import { Module } from '@nestjs/common';
import { ChannelModule } from '../channel';
import { WebAuthModule } from '../web-auth/web-auth.module';
import { ChannelHelloController } from './channel-hello.controller';
import { DevicesController } from './devices.controller';
import { DevicesRepository } from './repositories/devices.repository';
import { DevicesBridgeService } from './services/devices-bridge.service';
import { PairingService } from './services/pairing.service';

@Module({ imports: [WebAuthModule, ChannelModule], controllers: [DevicesController, ChannelHelloController], providers: [DevicesRepository, PairingService, DevicesBridgeService], exports: [PairingService, DevicesBridgeService] })
export class DevicesModule {}
