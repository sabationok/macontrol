// TEMP my-nestjs-kit shim — target: @my-nestjs-kit/discovery
import { Global, Module } from '@nestjs/common';
import { DiscoveryModule as NestDiscoveryModule } from '@nestjs/core';
import { DiscoveryIndexService } from './discovery-index.service';

@Global()
@Module({
  imports: [NestDiscoveryModule],
  providers: [DiscoveryIndexService],
  exports: [DiscoveryIndexService],
})
export class DiscoveryModule {}
