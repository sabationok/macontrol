import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';
import type { WebHostId } from '../types/web-host.types';

export class FindManyWebClientsQuery extends FindManyQueryBase {
  host?: WebHostId;
}
