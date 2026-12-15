import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';
import type { PairingAdapter } from '../types/pairing-adapter.types';

export class FindManyLinkedProfilesQuery extends FindManyQueryBase {
  adapter?: PairingAdapter;
  externalId?: number;
}
