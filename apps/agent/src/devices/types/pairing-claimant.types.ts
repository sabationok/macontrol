import type { DevicePairingRequest } from '@macontrol/contracts';

export type PairingClaimant = NonNullable<DevicePairingRequest['claimedBy']>;
