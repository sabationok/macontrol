import { Injectable } from '@nestjs/common';
import { PROTECTION_WINDOW_MS } from '@macontrol/channel';

const MAX_NONCES = 8192;

/** Nonce запитів у вікні часу: повторний — відмова. Лише в пам'яті; рестарт їх стирає, а вікно коротке. */
@Injectable()
export class ProtectionNonceService {
  private readonly _seen = new Map<string, number>();
  private _nextSweep = 0;

  /** true — nonce новий і запам'ятаний. Переповнення відмовляє, а не витісняє чинні nonce. */
  accept(deviceId: number, nonce: string, time: number): boolean {
    const now = Date.now();
    if (now >= this._nextSweep) {
      for (const [key, expiresAt] of this._seen) if (expiresAt < now) this._seen.delete(key);
      this._nextSweep = now + 1000;
    }
    const key = `${deviceId}:${nonce}`;
    if (this._seen.has(key) || this._seen.size >= MAX_NONCES) return false;
    this._seen.set(key, time + PROTECTION_WINDOW_MS);
    return true;
  }
}
