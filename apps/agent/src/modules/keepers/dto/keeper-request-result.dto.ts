import type { KeeperRequestEntity } from '../entities/keeper-request.entity';

/** Що вийшло з нового запиту: `created: false` — програма вже чекала, повернуто її запит, що чекає. */
export class KeeperRequestResultDto {
  request!: KeeperRequestEntity;
  created!: boolean;
}
