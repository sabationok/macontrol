import { Module } from '@nestjs/common';
import { CloudflareConnectionProvider } from './cloudflare-connection.provider';

@Module({ providers: [CloudflareConnectionProvider] })
export class CloudflareModule {}
