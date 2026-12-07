import { Bot, BotAction, BotParams, BotSource, type BotParamValue } from '../bot';
import { MACONTROL_BOT } from '../modules/constants/macontrol-bot';
import type { ModuleSource } from '../modules/types/module-source';
import { MEMORY_MODULE } from './constants/memory';
import { MemoryService } from './services/memory';

/** Дії «Памʼяті»: «Закрити…» програму з «Найбільше їдять». */
@Bot(MACONTROL_BOT, { namespace: MEMORY_MODULE })
export class MemoryBot {
  constructor(private readonly _memory: MemoryService) {}

  @BotAction('closeApp')
  async closeApp(@BotParams('app') app: BotParamValue | undefined, @BotSource() source: ModuleSource) {
    if (typeof app === 'string') await this._memory.closeApp(app, source);
  }
}
