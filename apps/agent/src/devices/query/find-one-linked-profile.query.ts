import { IdQuery } from '@my-nestjs-kit/sqlite';

import type { PairingAdapter } from '../types/pairing-adapter.types';

export class FindOneLinkedProfileQuery extends IdQuery {
  adapter?: PairingAdapter;
  externalId?: number;
  blocked?: boolean;
}
