import { Injectable } from '@nestjs/common';
import type { PairingAdapter } from '../types/pairing-adapter.types';
import type { PairingClaimant } from '../types/pairing-claimant.types';
import { LinkedProfilesRepository } from '../repositories/linked-profiles.repository';

@Injectable()
export class LinkedProfilesService {
  constructor(private readonly _profiles: LinkedProfilesRepository) {}

  touch(claimant: PairingClaimant): void {
    const now = new Date().toISOString();
    this._profiles.upsert(
      { ...claimant, firstSeenAt: now, lastSeenAt: now },
      { conflict: ['adapter', 'externalId'], update: ['username', 'name', 'lastSeenAt'] },
    );
  }

  list(adapter: PairingAdapter) {
    return this._profiles.findMany({ adapter }, { order: { lastSeenAt: 'DESC' } });
  }

  find(adapter: PairingAdapter, id: number) {
    return this._profiles.findOne({ adapter, id });
  }

  setBlocked(adapter: PairingAdapter, id: number, blocked: boolean): void {
    this._profiles.update({ adapter, id }, { blockedAt: blocked ? new Date().toISOString() : null });
  }

  /** Профіль за його ідентифікатором у мессенджері (для підпису пристрою: «через @username»). */
  findByExternal(adapter: PairingAdapter, externalId: number) {
    return this._profiles.findMany({ adapter, externalId })[0] ?? null;
  }

  isBlocked(adapter: PairingAdapter, externalId: number): boolean {
    return this._profiles.exists({ adapter, externalId, blocked: true });
  }
}
