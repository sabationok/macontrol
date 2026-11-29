import { Module } from '@nestjs/common';
import { BotModule } from '../bot';
import { SettingsModule } from '../settings/settings.module';
import { SecurityBot } from './security.bot';
import { SecurityMacModule } from './security.mac-module';
import { SecurityPolicyService } from './services/security-policy.service';

/** Політика каналів («Безпека»): її читає ModulesService перед кожною командою, змінює лише Mac. */
@Module({
  imports: [SettingsModule, BotModule],
  providers: [SecurityPolicyService, SecurityMacModule, SecurityBot],
  exports: [SecurityPolicyService, SecurityMacModule],
})
export class SecurityModule {}
