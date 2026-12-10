import { Module } from '@nestjs/common';
import { SecureChannelService } from './services/secure-channel.service';

/** Криптографія каналу; `hello` з підписом пристрою приймає модуль пристроїв. */
@Module({ providers: [SecureChannelService], exports: [SecureChannelService] })
export class ChannelModule {}
