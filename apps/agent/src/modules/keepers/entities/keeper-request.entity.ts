import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, StateDateColumn } from '@my-nestjs-kit/sqlite';
import type { KeeperHoldEnd, KeeperRequestVia } from '../types/keeper-rule.types';

/**
 * Запит програми тримати Mac без сну. Чекає — ні `allowedAt`, ні `deniedAt`. Дозволений запит від програми (`via`
 * `app`) — утримання до `holdUntil`, доки `endedAt` не поставлено. Записи — і для «Останніх запитів».
 */
@Entity('keeper_requests')
@Index(['app'], { name: 'keeper_requests_app' })
export class KeeperRequestEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ type: 'text' }) app!: string;
  @Column({ type: 'text' }) title!: string;
  /** Навіщо, словами програми («поки йде задача»); для macOS — причина з утримання. */
  @Column({ type: 'text', nullable: true }) reason!: string | null;
  @Column({ type: 'text' }) via!: KeeperRequestVia;
  /** Секрет запиту: лише програма, що його створила, бачить стан і відпускає Mac (id послідовні). */
  @Column({ type: 'text' }) token!: string;
  /** Скільки програма просила, хв; null — не сказала. */
  @Column({ type: 'integer', nullable: true }) holdMinutes!: number | null;
  @CreateDateColumn() createdAt!: string;
  @StateDateColumn() allowedAt!: string | null;
  @StateDateColumn() deniedAt!: string | null;
  /** До коли тримати після дозволу; null — без обмеження. */
  @Column({ type: 'text', nullable: true }) holdUntil!: string | null;
  @StateDateColumn() endedAt!: string | null;
  @Column({ type: 'text', nullable: true }) endReason!: KeeperHoldEnd | null;
}
