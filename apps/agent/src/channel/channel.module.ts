import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { PlainReadsService } from './services/plain-reads.service';
import { SecureChannelService } from './services/secure-channel.service';

/** Криптографія каналу; `hello` з підписом пристрою приймає модуль пристроїв. */
@Module({ imports: [DiscoveryModule], providers: [SecureChannelService, PlainReadsService], exports: [SecureChannelService, PlainReadsService] })
export class ChannelModule {}
