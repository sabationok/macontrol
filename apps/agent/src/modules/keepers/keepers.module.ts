import { Global, Module } from '@nestjs/common';
import { KeepersController } from './controllers/keepers.controller';
import { KeepersService } from './keepers.service';
import { KeepersListener } from './listeners/keepers.listener';
import { KeeperRequestsRepository } from './repositories/keeper-requests.repository';
import { KeeperRulesRepository } from './repositories/keeper-rules.repository';
import { KeeperRequestsService } from './services/keeper-requests.service';
import { KeeperRulesService } from './services/keeper-rules.service';
import { KeepersCountedService } from './services/keepers-counted.service';

/**
 * Дані Keepers: утримання macOS, правила, запити програм і їх API. Сторінки й дії (`KeepersMacModule`, `KeepersBot`) —
 * у ModulesModule.
 */
@Global()
@Module({
  controllers: [KeepersController],
  providers: [KeeperRulesRepository, KeeperRequestsRepository, KeepersService, KeeperRulesService, KeeperRequestsService, KeepersCountedService, KeepersListener],
  exports: [KeepersService, KeeperRulesService, KeeperRequestsService, KeepersCountedService],
})
export class KeepersModule {}
