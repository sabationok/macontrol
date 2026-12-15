import { Global, Module } from '@nestjs/common';
import { NoticeStatesRepository } from './repositories/notice-states.repository';
import { NoticesService } from './services/notices.service';

/**
 * Одноразові сповіщення сторінок: закриті ID у SQLite. Дію `notices.dismiss` приймає ModulesService (сторінки
 * модуля «notices» немає), стейт `notices.dismissed` збирає AppStateService.
 */
@Global()
@Module({ providers: [NoticeStatesRepository, NoticesService], exports: [NoticesService] })
export class NoticesModule {}
