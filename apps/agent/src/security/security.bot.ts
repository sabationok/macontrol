import { Bot, BotAction, BotParams, BotSource, type BotParamValue } from '../bot';
import { MACONTROL_BOT } from '../modules/constants/macontrol-bot';
import type { ModuleSource } from '../modules/types/module-source';
import { SECURITY_MODULE } from './constants/security';
import { SecurityLevelService } from './services/security-level.service';
import { SecurityPolicyService } from './services/security-policy.service';

/** Дії сторінки «Безпека». Лише з Mac: канал не може сам собі дозволити більше. Команди в Telegram немає. */
@Bot(MACONTROL_BOT, { namespace: SECURITY_MODULE })
export class SecurityBot {
  constructor(
    private readonly _policy: SecurityPolicyService,
    private readonly _level: SecurityLevelService,
  ) {}

  /** Рівень безпеки з вибору в «Рівень»: від нього залежить довжина пароля Web UI. Лише з Mac. */
  @BotAction('level')
  level(@BotParams('value') value: BotParamValue | undefined, @BotSource() source: ModuleSource) {
    if (source !== 'mac') throw new Error('Змінити можна лише в аппці на Mac');
    if (typeof value !== 'string') throw new Error('Потрібен рівень');
    this._level.set(value);
  }

  /** Вибір у рядку: `allow` / `deny` — своє значення вузла, `inherit` — як у батька. */
  @BotAction('set')
  set(
    @BotParams('channel') channel: BotParamValue | undefined,
    @BotParams('group') group: BotParamValue | undefined,
    @BotParams('value') value: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ) {
    if (source !== 'mac') throw new Error('Змінити можна лише в аппці на Mac');
    if (typeof channel !== 'string' || typeof group !== 'string') throw new Error('Потрібні канал і група');
    if (value !== 'allow' && value !== 'deny' && value !== 'inherit') throw new Error('Значення: allow, deny або inherit');
    this._policy.set(channel, group, value === 'inherit' ? null : value);
  }
}
