import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { ChannelModule } from '../channel';
import { WebAuthModule } from '../web-auth/web-auth.module';
import { DevicesController } from './devices.controller';
import { DevicesRepository } from './repositories/devices.repository';
import { DevicesBridgeService } from './services/devices-bridge.service';
import { LinkedProfilesRepository } from './repositories/linked-profiles.repository';
import { LinkedProfilesService } from './services/linked-profiles.service';
import { WebEntryService } from './services/web-entry.service';
import { PairingService } from './services/pairing.service';

@Module({ imports: [WebAuthModule, DiscoveryModule, ChannelModule], controllers: [DevicesController], providers: [DevicesRepository, LinkedProfilesRepository, LinkedProfilesService, PairingService, DevicesBridgeService, WebEntryService], exports: [PairingService, WebEntryService, LinkedProfilesService, DevicesBridgeService] })
export class DevicesModule {}
