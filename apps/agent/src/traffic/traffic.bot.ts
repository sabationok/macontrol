import { HttpStatus } from '@nestjs/common';
import { Bot, BotAction, BotParams, type BotParamValue } from '../bot';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { MACONTROL_BOT } from '../modules/constants/macontrol-bot';
import { TRAFFIC_LIMIT_DISABLED, TRAFFIC_MODULE, trafficAppKey } from './constants/traffic';
import { TrafficLimitsService } from './services/traffic-limits.service';
import { TrafficService } from './services/traffic.service';
import { NETWORK_COST_VALUES, NETWORK_KIND_LABEL, NETWORK_KIND_NONE, type NetworkCost, type NetworkKind } from './constants/networks';
import { NetworksService } from './services/networks.service';

/** Назва мережі від власника: не довша, щоб влазила в рядок меню. */
const MAX_NETWORK_NAME = 40;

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

/** id мережі з params: ціле число, мережа є в реєстрі. */
function networkId(networks: NetworksService, raw: BotParamValue | undefined): number {
  if (typeof raw !== 'number' || !networks.findOne(raw)) throw invalid('Немає такої мережі');
  return raw;
}

/**
 * Дії «Трафіку»: ліміти програм (додати, змінити, зняти) і мережі з реєстру (назва, вид, «дорога»). Команди в
 * Telegram немає.
 */
@Bot(MACONTROL_BOT, { namespace: TRAFFIC_MODULE })
export class TrafficBot {
  constructor(
    private readonly _limits: TrafficLimitsService,
    private readonly _networks: NetworksService,
    private readonly _traffic: TrafficService,
  ) {}

  /** Форма «Перейменувати»: порожня назва — знову як Wi-Fi. */
  @BotAction('renameNetwork')
  renameNetwork(@BotParams('id') id: BotParamValue | undefined, @BotParams('name') name: BotParamValue | undefined) {
    const value = typeof name === 'string' ? name.trim() : '';
    if (value.length > MAX_NETWORK_NAME) throw invalid(`Назва — до ${MAX_NETWORK_NAME} символів`);
    this._networks.update(networkId(this._networks, id), { name: value || null });
  }

  @BotAction('setNetworkKind')
  setNetworkKind(@BotParams('id') id: BotParamValue | undefined, @BotParams('value') value: BotParamValue | undefined) {
    if (value !== NETWORK_KIND_NONE && !(typeof value === 'string' && value in NETWORK_KIND_LABEL)) throw invalid('Невідомий вид мережі');
    this._networks.update(networkId(this._networks, id), { kind: value === NETWORK_KIND_NONE ? null : (value as NetworkKind) });
  }

  @BotAction('setNetworkCost')
  setNetworkCost(@BotParams('id') id: BotParamValue | undefined, @BotParams('value') value: BotParamValue | undefined) {
    if (!NETWORK_COST_VALUES.includes(value as NetworkCost)) throw invalid('Невідома вартість');
    this._networks.update(networkId(this._networks, id), { cost: value as NetworkCost });
  }

  @BotAction('addLimit')
  addLimit(@BotParams('app') app: BotParamValue | undefined, @BotParams('limit') limit: BotParamValue | undefined) {
    const name = typeof app === 'string' ? app.trim() : '';
    if (!name) throw invalid('Вкажіть програму');
    this._limits.save({ app: name, limitMb: parseLimitMb(limit) });
  }

  /**
   * Select «На день» на сторінці програми: `key` — ключ програми з роуту сторінки-шаблону, `value` — розмір у МБ або
   * `off` (зняти ліміт програми).
   */
  @BotAction('setAppLimit')
  setAppLimit(@BotParams('key') key: BotParamValue | undefined, @BotParams('value') value: BotParamValue | undefined) {
    const name = typeof key === 'string' ? this._appName(key) : null;
    if (!name) throw invalid('Немає такої програми');
    if (value !== TRAFFIC_LIMIT_DISABLED) return this._limits.save({ app: name, limitMb: parseLimitMb(value) });
    const existing = this._limits.list().find((limit) => limit.app === name);
    if (existing) this._limits.remove({ id: existing.id });
  }

  /** Select у рядку ліміту: `value` — новий розмір у МБ або `off` (зняти ліміт). */
  @BotAction('setLimit')
  setLimit(@BotParams('id') id: BotParamValue | undefined, @BotParams('value') value: BotParamValue | undefined) {
    if (typeof id !== 'number') throw invalid('Немає ліміту');
    if (value === TRAFFIC_LIMIT_DISABLED) this._limits.remove({ id });
    else this._limits.resize({ id, limitMb: parseLimitMb(value) });
  }

  /** Назва програми за ключем роуту: серед сьогоднішніх програм і тих, що мають ліміт. */
  private _appName(key: string): string | null {
    const names = [...this._traffic.apps().map((app) => app.name), ...this._limits.list().map((limit) => limit.app)];
    return names.find((name) => trafficAppKey(name) === key) ?? null;
  }
}
