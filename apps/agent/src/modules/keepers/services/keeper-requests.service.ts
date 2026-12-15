import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Subject } from 'rxjs';
import { ModuleEventsService } from '../../../common/events/module-events.service';
import { ModuleNotifyEvent } from '../../../common/events/module-notify.event';
import { KEEPERS_MODULE, KEEPERS_RECENT_LIMIT } from '../constants/keepers';
import { KEEPERS_NOTIFICATION } from '../constants/keepers-notifications';
import type { CreateKeeperRequestDto } from '../dto/create-keeper-request.dto';
import type { KeeperRequestIdDto } from '../dto/keeper-request-id.dto';
import type { KeeperRequestResultDto } from '../dto/keeper-request-result.dto';
import type { KeepersPolicyDto } from '../dto/keepers-policy.dto';
import type { KeeperRequestEntity } from '../entities/keeper-request.entity';
import { keeperAppKey } from '../helpers/keeper-app-key';
import { keeperHoldUntil } from '../helpers/keeper-hold-until';
import { KeeperRequestsRepository } from '../repositories/keeper-requests.repository';
import type { KeeperHoldEnd } from '../types/keeper-rule.types';
import { KeeperRulesService } from './keeper-rules.service';

/**
 * Запити програм тримати Mac без сну і дозволені утримання. Рішення — за правилом програми, без правила — за
 * «Новими програмами». «Заборонити» — лише наше рішення: з самою програмою і macOS нічого не робимо.
 * TODO(worker): дозволене утримання від програми (`via: 'app'`) поки лише записується; тримати Mac буде воркер
 * (примітив `keeperHold` / `keeperRelease`, нотатка keepers-apps-rules), коли він з'явиться.
 */
@Injectable()
export class KeeperRequestsService {
  /** Запит з'явився, отримав відповідь чи утримання скінчилось: сторінки Keepers міняють структуру. */
  readonly changed$ = new Subject<void>();

  constructor(
    private readonly _requests: KeeperRequestsRepository,
    private readonly _rules: KeeperRulesService,
    private readonly _events: ModuleEventsService,
  ) {}

  /** Запити, що чекають відповіді власника. */
  pending(): KeeperRequestEntity[] {
    return this._requests.findMany({ allowed: false, denied: false }, { order: { id: 'ASC' } });
  }

  /** Дозволені утримання від програм, що ще тривають. */
  holds(): KeeperRequestEntity[] {
    return this._requests.findMany({ via: 'app', allowed: true, ended: false }, { order: { id: 'ASC' } });
  }

  recent(): KeeperRequestEntity[] {
    return this._requests.findMany({ pagination: { limit: KEEPERS_RECENT_LIMIT } }, { order: { id: 'DESC' } });
  }

  find(dto: KeeperRequestIdDto): KeeperRequestEntity | null {
    return this._requests.findOne({ id: dto.id });
  }

  /**
   * Новий запит: за правилом програми одразу дозволений чи відхилений, або чекає власника (і йде в Telegram).
   * Програма, що вже чекає, нового запиту не отримує: повертається той самий (`created: false`).
   */
  request(dto: CreateKeeperRequestDto, policy: KeepersPolicyDto): KeeperRequestResultDto {
    const app = keeperAppKey(dto.app);
    const [waiting] = this._requests.findMany({ app, via: dto.via, allowed: false, denied: false, pagination: { limit: 1 } });
    if (waiting) return { request: waiting, created: false };
    const rule = this._rules.find(app);
    const decision = rule?.rule ?? (dto.via === 'app' ? policy.newRequest : policy.newAssertion);
    const created = this._requests.create({ ...dto, app, token: randomBytes(24).toString('base64url') });
    if (decision === 'allow') return { request: this._allow(created, policy), created: true };
    if (decision === 'deny') return { request: this._deny(created), created: true };
    this._events.notify(new ModuleNotifyEvent({
      source: KEEPERS_MODULE,
      type: KEEPERS_NOTIFICATION.request,
      title: `✋ ${created.title} просить тримати Mac без сну`,
      body: 'Відповісти: Keepers → Програми',
      fields: {
        ...(created.reason ? { Навіщо: created.reason } : {}),
        ...(created.holdMinutes ? { Скільки: `${created.holdMinutes} хв` } : {}),
        Звідки: created.via === 'app' ? 'запит через MaControl' : 'сам блокує сон (macOS)',
      },
    }));
    this.changed$.next();
    return { request: created, created: true };
  }

  /**
   * «Дозволити» від власника. Програма отримує дозвіл, доки його не заберуть: без правила зʼявляється `allow` з
   * запиту. Явне правило власника («Питати») не переписуємо.
   */
  allow(dto: KeeperRequestIdDto, policy: KeepersPolicyDto): KeeperRequestEntity | null {
    const request = this._pendingById(dto);
    if (!request) return null;
    if (!this._rules.find(request.app)) this._rules.save({ app: request.app, title: request.title, rule: 'allow', maxHoldMinutes: null, origin: 'request' });
    return this._allow(request, policy);
  }

  /** «Відхилити». Процес з утримань macOS після відмови отримує правило «Заборонити», щоб не питати щоразу. */
  deny(dto: KeeperRequestIdDto): KeeperRequestEntity | null {
    const request = this._pendingById(dto);
    if (!request) return null;
    if (request.via === 'macos' && !this._rules.find(request.app)) {
      this._rules.save({ app: request.app, title: request.title, rule: 'deny', maxHoldMinutes: null, origin: 'request' });
    }
    return this._deny(request);
  }

  /** Програма сама відпускає Mac (`DELETE /api/keepers/requests/:id`). */
  release(dto: KeeperRequestIdDto): KeeperRequestEntity | null {
    const request = this._requests.findOne({ id: dto.id });
    if (!request) return null;
    if (request.allowedAt && !request.endedAt) this._end([request], 'released');
    else if (!request.allowedAt && !request.deniedAt) this._requests.update({ id: request.id }, { deniedAt: new Date().toISOString() });
    this.changed$.next();
    return this._requests.findOne({ id: dto.id });
  }

  /** Власник забрав дозвіл програми: її утримання, що тривають, кінчаються. */
  revoke(app: string) {
    const holds = this._requests.findMany({ app: keeperAppKey(app), via: 'app', allowed: true, ended: false });
    if (holds.length) this._end(holds, 'revoked');
    this.changed$.next();
  }

  /** Утримання, чий час вийшов: кінчаються, власнику — сповіщення. */
  expire(now = new Date()) {
    const expired = this._requests.findMany({ via: 'app', allowed: true, ended: false, holdUntilBefore: now.toISOString() });
    if (!expired.length) return;
    this._end(expired, 'expired');
    for (const request of expired) {
      this._events.notify(new ModuleNotifyEvent({
        source: KEEPERS_MODULE,
        type: KEEPERS_NOTIFICATION.expired,
        title: `⏱ ${request.title} більше не тримає Mac`,
        body: 'Вийшов час, який MaControl дав на цей запит.',
        fields: {},
      }));
    }
    this.changed$.next();
  }

  private _pendingById(dto: KeeperRequestIdDto): KeeperRequestEntity | null {
    const request = this._requests.findOne({ id: dto.id });
    return request && !request.allowedAt && !request.deniedAt ? request : null;
  }

  private _allow(request: KeeperRequestEntity, policy: KeepersPolicyDto): KeeperRequestEntity {
    const now = new Date();
    const limit = this._rules.find(request.app)?.maxHoldMinutes ?? policy.maxHoldMinutes;
    const holdUntil = request.via === 'app' ? keeperHoldUntil(now, request.holdMinutes, limit) : null;
    this._requests.update({ id: request.id }, { allowedAt: now.toISOString(), holdUntil });
    this.changed$.next();
    return this._requests.findOne({ id: request.id }) as KeeperRequestEntity;
  }

  private _deny(request: KeeperRequestEntity): KeeperRequestEntity {
    this._requests.update({ id: request.id }, { deniedAt: new Date().toISOString() });
    this.changed$.next();
    return this._requests.findOne({ id: request.id }) as KeeperRequestEntity;
  }

  private _end(requests: KeeperRequestEntity[], reason: KeeperHoldEnd) {
    const endedAt = new Date().toISOString();
    for (const request of requests) this._requests.update({ id: request.id }, { endedAt, endReason: reason });
  }
}
