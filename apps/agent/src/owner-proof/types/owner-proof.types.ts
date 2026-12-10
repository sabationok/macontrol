/** Підтвердження Touch ID для однієї дії: `id` іде з формою як `params.proof`, діє до `expiresAt` (мс). */
export interface OwnerProofGrant {
  id: string;
  action: string;
  expiresAt: number;
}
