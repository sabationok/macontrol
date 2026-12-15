import type { PairingConfirmation } from '@macontrol/contracts';
import type { PairingAdapter } from './pairing-adapter.types';

/** Що провайдер підтвердження заявляє про себе: PairingService збирає їх через DiscoveryService. */
export interface PairingConfirmAdapterManifest {
  adapter: PairingAdapter;
  confirmation(code?: string): Omit<PairingConfirmation, 'adapter'> | null;
}
