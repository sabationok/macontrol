import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';
import type { KeeperRequestVia } from '../types/keeper-rule.types';

export class FindManyKeeperRequestsQuery extends FindManyQueryBase {
  app?: string;
  via?: KeeperRequestVia;
  allowed?: boolean;
  denied?: boolean;
  ended?: boolean;
  /** Утримання, чий час вийшов до цієї миті. */
  holdUntilBefore?: string;
}
