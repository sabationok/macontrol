import { HttpStatus } from '@nestjs/common';
import { Bot, BotAction, BotParams, type BotParamValue } from '../bot';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { MACONTROL_BOT } from '../modules/constants/macontrol-bot';
import { TRAFFIC_LIMIT_OFF, TRAFFIC_MODULE } from './constants/traffic';
import { TrafficLimitsService } from './services/traffic-limits.service';

const MIN_LIMIT_MB = 10;
const MAX_LIMIT_MB = 100_000;

function invalid(message: string): AppException {
  return new AppException(API_ERROR_CODES.invalidCommand, message, HttpStatus.BAD_REQUEST);
}

/** Розмір ліміту з форми чи select-а: ціле число МБ у межах або помилка для власника. */
function parseLimitMb(raw: BotParamValue | undefined): number {
  const value = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
  if (!Number.isInteger(value) || value < MIN_LIMIT_MB || value > MAX_LIMIT_MB) throw invalid(`Ліміт — ціле число від ${MIN_LIMIT_MB} до ${MAX_LIMIT_MB} МБ`);
  return value;
}

/** Дії сторінки «Трафік → Ліміти»: додати ліміт програми, змінити або зняти. Команди в Telegram немає. */
@Bot(MACONTROL_BOT, { namespace: TRAFFIC_MODULE })
export class TrafficBot {
  constructor(private readonly _limits: TrafficLimitsService) {}

  @BotAction('addLimit')
  addLimit(@BotParams('app') app: BotParamValue | undefined, @BotParams('limit') limit: BotParamValue | undefined) {
    const name = typeof app === 'string' ? app.trim() : '';
    if (!name) throw invalid('Вкажіть програму');
    this._limits.save({ app: name, limitMb: parseLimitMb(limit) });
  }

  /** Select у рядку ліміту: `value` — новий розмір у МБ або `off` (зняти ліміт). */
  @BotAction('setLimit')
  setLimit(@BotParams('id') id: BotParamValue | undefined, @BotParams('value') value: BotParamValue | undefined) {
    if (typeof id !== 'number') throw invalid('Немає ліміту');
    if (value === TRAFFIC_LIMIT_OFF) this._limits.remove({ id });
    else this._limits.resize({ id, limitMb: parseLimitMb(value) });
  }
}
