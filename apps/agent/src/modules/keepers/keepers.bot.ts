import { HttpStatus } from '@nestjs/common';
import { Bot, BotAction, BotCtx, BotParams, type BotParamValue } from '../../bot';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import { MACONTROL_BOT } from '../constants/macontrol-bot';
import type { ModuleContext } from '../types/module-manifest';
import { KEEPERS_MODULE } from './constants/keepers';
import { KEEPER_RULE_VALUES } from './constants/keepers-settings';
import { keepersPolicy } from './helpers/keepers-policy';
import { KeeperRequestsService } from './services/keeper-requests.service';
import { KeeperRulesService } from './services/keeper-rules.service';
import type { KeeperRuleValue } from './types/keeper-rule.types';

const MIN_HOLD = 5;
const MAX_HOLD = 1440;

function invalid(message: string): AppException {
  return new AppException(API_ERROR_CODES.invalidCommand, message, HttpStatus.BAD_REQUEST);
}

function numberId(raw: BotParamValue | undefined, what: string): number {
  if (typeof raw !== 'number') throw invalid(what);
  return raw;
}

function ruleValue(raw: BotParamValue | undefined): KeeperRuleValue {
  if (typeof raw !== 'string' || !KEEPER_RULE_VALUES.includes(raw as KeeperRuleValue)) throw invalid('Оберіть правило');
  return raw as KeeperRuleValue;
}

function name(raw: BotParamValue | undefined): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) throw invalid('Вкажіть програму');
  return value;
}

/** Ліміт з форми «Додати програму», хв: ціле в межах або помилка; порожньо — як у налаштуваннях. */
function holdMinutes(raw: BotParamValue | undefined): number | null {
  if (raw === undefined || raw === '') return null;
  const value = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isInteger(value) || value < MIN_HOLD || value > MAX_HOLD) throw invalid(`Ліміт — від ${MIN_HOLD} до ${MAX_HOLD} хв`);
  return value;
}

/** Дії сторінок Keepers «Програми» і «Правила». Команди в Telegram немає. */
@Bot(MACONTROL_BOT, { namespace: KEEPERS_MODULE })
export class KeepersBot {
  constructor(
    private readonly _rules: KeeperRulesService,
    private readonly _requests: KeeperRequestsService,
  ) {}

  /** «Дозволити» запит. */
  @BotAction('allow')
  allow(@BotParams('id') id: BotParamValue | undefined, @BotCtx() ctx: ModuleContext) {
    if (!this._requests.allow({ id: numberId(id, 'Немає запиту') }, keepersPolicy(ctx))) throw invalid('Запит уже не чекає');
  }

  /** «Відхилити» запит. */
  @BotAction('deny')
  deny(@BotParams('id') id: BotParamValue | undefined) {
    if (!this._requests.deny({ id: numberId(id, 'Немає запиту') })) throw invalid('Запит уже не чекає');
  }

  /** «Відкликати» в «З дозволом»: правило програми зникає, її утримання кінчаються. */
  @BotAction('revoke')
  revoke(@BotParams('id') id: BotParamValue | undefined) {
    const removed = this._rules.remove({ id: numberId(id, 'Немає правила') });
    if (removed) this._requests.revoke(removed.app);
  }

  /** Перемикач у «Зараз тримають»: увімкнено — правило «Дозволити», вимкнено — «Заборонити». */
  @BotAction('respect')
  respect(@BotParams('app') app: BotParamValue | undefined, @BotParams('value') value: BotParamValue | undefined) {
    const process = name(app);
    const existing = this._rules.find(process);
    const rule: KeeperRuleValue = value === true || value === 'true' ? 'allow' : 'deny';
    this._rules.save({ app: process, title: existing?.title ?? process, rule, maxHoldMinutes: existing?.maxHoldMinutes ?? null, origin: existing?.origin ?? 'manual' });
  }

  /** Select у рядку правила. */
  @BotAction('setRule')
  setRule(@BotParams('id') id: BotParamValue | undefined, @BotParams('value') value: BotParamValue | undefined) {
    const ruleId = numberId(id, 'Немає правила');
    const rule = ruleValue(value);
    const existing = this._rules.findById({ id: ruleId });
    this._rules.set({ id: ruleId, rule });
    if (existing?.rule === 'allow' && rule !== 'allow') this._requests.revoke(existing.app);
  }

  /** «Прибрати правило»: далі програма йде за «Новими програмами». */
  @BotAction('removeRule')
  removeRule(@BotParams('id') id: BotParamValue | undefined) {
    const removed = this._rules.remove({ id: numberId(id, 'Немає правила') });
    if (removed?.rule === 'allow') this._requests.revoke(removed.app);
  }

  /** Форма «Додати програму». */
  @BotAction('addRule')
  addRule(@BotParams('app') app: BotParamValue | undefined, @BotParams('rule') rule: BotParamValue | undefined, @BotParams('maxHold') maxHold: BotParamValue | undefined) {
    const title = name(app);
    const value = ruleValue(rule ?? 'allow');
    this._rules.save({ app: title, title, rule: value, maxHoldMinutes: value === 'allow' ? holdMinutes(maxHold) : null, origin: 'manual' });
  }
}
