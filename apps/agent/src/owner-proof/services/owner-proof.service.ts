import { HttpStatus, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Subject } from 'rxjs';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import { OwnerAuthService } from '../../mac-worker/services/owner-auth.service';
import type { OwnerProofGrant } from '../types/owner-proof.types';

/** Скільки дійсне підтвердження Touch ID від моменту «прове́рки» до відправки форми. */
export const OWNER_PROOF_TTL_MS = 120_000;

/**
 * Підтвердження власника для захищених дій (скіл `secure-actions`, тут — Touch ID). Спершу Mac питає Touch ID
 * (`prove`), і лише після успіху сервер видає одноразовий `proof` з прив'язкою до дії. Форма відправляє його
 * разом із дією; `take` погашає його до запуску хендлера, тож повтор і чужа дія не проходять.
 * Видане підтвердження йде в стейт (`live.<module>.proof`), щоб Mac відкрив форму лише після успіху.
 */
@Injectable()
export class OwnerProofService {
  /** Видане підтвердження (або `null`, коли останнє погашене / прострочене): канал оновлює стейт. */
  readonly changed$ = new Subject<OwnerProofGrant | null>();
  private readonly _grants = new Map<string, OwnerProofGrant>();
  private _latest: OwnerProofGrant | null = null;

  constructor(private readonly _ownerAuth: OwnerAuthService) {}

  /** Лише з Mac: питає Touch ID з причиною дії і видає підтвердження. Кидає, якщо власник відмовив. */
  async prove(action: string, reason: string, source: string): Promise<OwnerProofGrant> {
    if (source !== 'mac') throw new AppException(API_ERROR_CODES.channelForbidden, 'Підтвердити можна лише в аппці на Mac');
    await this._ownerAuth.confirm(reason);
    this._prune();
    const grant: OwnerProofGrant = { id: randomBytes(18).toString('base64url'), action, expiresAt: Date.now() + OWNER_PROOF_TTL_MS };
    this._grants.set(grant.id, grant);
    this._latest = grant;
    this.changed$.next(grant);
    return grant;
  }

  /** Погашає підтвердження незалежно від результату: одна спроба на один `id`. Дійсне лише для своєї дії. */
  take(id: string | undefined, action: string): void {
    const grant = id ? this._grants.get(id) : undefined;
    if (id) this._grants.delete(id);
    if (grant && this._latest?.id === grant.id) {
      this._latest = null;
      this.changed$.next(null);
    }
    if (!grant || grant.action !== action || grant.expiresAt <= Date.now()) {
      throw new AppException(API_ERROR_CODES.ownerProofRequired, 'Потрібне підтвердження Touch ID на Mac', HttpStatus.PRECONDITION_REQUIRED);
    }
  }

  /** Останнє видане й ще дійсне підтвердження для стейту. */
  get latest(): OwnerProofGrant | null {
    return this._latest && this._latest.expiresAt > Date.now() ? this._latest : null;
  }

  private _prune() {
    const now = Date.now();
    for (const [id, grant] of this._grants) if (grant.expiresAt <= now) this._grants.delete(id);
  }
}
