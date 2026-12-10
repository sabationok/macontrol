import type { KeeperRequestEntity } from '../entities/keeper-request.entity';

/** Новий запит: від програми через API (`via: 'app'`) або новий процес в утриманнях macOS (`via: 'macos'`). */
export class CreateKeeperRequestDto implements Pick<KeeperRequestEntity, 'app' | 'title' | 'reason' | 'via' | 'holdMinutes'> {
  app!: string;
  title!: string;
  reason!: string | null;
  via!: KeeperRequestEntity['via'];
  holdMinutes!: number | null;
}
