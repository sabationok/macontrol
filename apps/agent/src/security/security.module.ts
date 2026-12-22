import { Module } from '@nestjs/common';
import { BotModule } from '../bot';
import { SettingsModule } from '../settings/settings.module';
import { SecurityBot } from './security.bot';
import { SecurityView } from './security.view';
import { SecurityLevelService } from './services/security-level.service';
import { SecurityPolicyService } from './services/security-policy.service';

/** Політика каналів («Безпека»): її читає ModulesService перед кожною командою, змінює лише Mac. */
@Module({
  imports: [SettingsModule, BotModule],
  providers: [SecurityPolicyService, SecurityLevelService, SecurityView, SecurityBot],
  exports: [SecurityPolicyService, SecurityLevelService, SecurityView],
})
export class SecurityModule {}
