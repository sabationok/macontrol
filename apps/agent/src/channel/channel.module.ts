import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { EncryptionController } from './encryption.controller';
import { ProtectionConfigService } from './services/protection-config.service';
import { ProtectionNonceService } from './services/protection-nonce.service';
import { SecureChannelService } from './services/secure-channel.service';

/** Ключ сервера, конфіг захисту (`GET /api/encryption`) і nonce запитів; сам захист робить `ProtectionGuard`. */
@Module({
  imports: [DiscoveryModule],
  controllers: [EncryptionController],
  providers: [SecureChannelService, ProtectionConfigService, ProtectionNonceService],
  exports: [SecureChannelService, ProtectionConfigService, ProtectionNonceService],
})
export class ChannelModule {}
