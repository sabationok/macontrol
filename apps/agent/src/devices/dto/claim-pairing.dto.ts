import type { PairingClaimant } from '../types/pairing-claimant.types';

export class ClaimPairingDto {
  code!: string;
  claimant!: PairingClaimant;
  isOwner!: boolean;
}
