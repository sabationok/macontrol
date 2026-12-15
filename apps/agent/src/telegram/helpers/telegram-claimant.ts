import type { User } from 'telegraf/types';
import type { PairingClaimant } from '../../devices';

export function telegramClaimant(user: User): PairingClaimant {
  return {
    adapter: 'telegram',
    externalId: user.id,
    username: user.username ?? null,
    name: [user.first_name, user.last_name].filter(Boolean).join(' '),
  };
}
