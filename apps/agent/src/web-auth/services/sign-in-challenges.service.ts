import { Injectable } from '@nestjs/common';
import { createChallenge, parseProof, verifyProof, type SignChallenge } from 'auth-by-sign';
import { SecureChannelService } from '../../channel';
import type { IssuedSignInChallenge } from '../types/sign-in-challenge.types';
import { DashboardPasswordService } from './dashboard-password.service';

const PURPOSE = 'signin';
const SUBJECT = 'owner';
const TTL_MS = 2 * 60 * 1000;
/** Більше відкритих challenge на пристрій не тримаємо: старіший іде першим. */
const MAX_PER_DEVICE = 4;

/**
 * Вхід підписом (`auth-by-sign`): challenge живе 2 хв у пам'яті, прив'язаний до пристрою, і береться один раз,
 * хоч би чим скінчилась перевірка. `server` — `macontrol:<ключ каналу>`: підпис для іншого сервера тут не діє.
 */
@Injectable()
export class SignInChallengesService {
  private readonly _issued = new Map<string, IssuedSignInChallenge>();
  private readonly _server: string;

  constructor(
    channel: SecureChannelService,
    private readonly _password: DashboardPasswordService,
  ) {
    this._server = `macontrol:${channel.publicKey}`;
  }

  /** Новий challenge для пристрою; кидає PASSWORD_NOT_SET / TOO_MANY_ATTEMPTS. */
  async issue(deviceId: number): Promise<SignChallenge> {
    this._password.checkAttempts(deviceId);
    const { salt, iterations } = await this._password.credential();
    this._prune(deviceId);
    const challenge = createChallenge({ server: this._server, purpose: PURPOSE, subject: SUBJECT, kdf: { salt, iterations }, ttlMs: TTL_MS });
    this._issued.set(challenge.id, { challenge, deviceId });
    return challenge;
  }

  /** Перевіряє підпис; кидає INVALID_PASSWORD (і рахує спробу) або TOO_MANY_ATTEMPTS. */
  async verify(deviceId: number, proof: string): Promise<void> {
    this._password.checkAttempts(deviceId);
    const id = parseProof(proof)?.id;
    const issued = id ? this._issued.get(id) : undefined;
    if (id) this._issued.delete(id);
    const challenge = issued?.deviceId === deviceId ? issued.challenge : null;
    const credential = await this._password.credential();
    const ok = await verifyProof({ credential, challenge, proof, server: this._server, purpose: PURPOSE, subject: SUBJECT });
    this._password.recordAttempt(deviceId, ok);
  }

  private _prune(deviceId: number): void {
    const now = Date.now();
    const own: string[] = [];
    for (const [id, issued] of this._issued) {
      if (issued.challenge.expiresAt <= now) this._issued.delete(id);
      else if (issued.deviceId === deviceId) own.push(id);
    }
    while (own.length >= MAX_PER_DEVICE) this._issued.delete(own.shift()!);
  }
}
