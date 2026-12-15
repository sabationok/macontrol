import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, StateDateColumn, UpdateDateColumn } from '@my-nestjs-kit/sqlite';

/**
 * Стан одноразового сповіщення (`UiNotice.once`). Рядок на ID (унікальний індекс з міграції
 * `2026-12-10-019-notices`); закрите — `dismissedAt`. Один на сервер: закрите на Mac не видно і у вебі.
 */
@Entity('notice_states')
export class NoticeStateEntity {
  @PrimaryGeneratedColumn() id!: number;
  /** ID сповіщення з версією, як у `UiNotice.once` (`proximity.bluetooth@1`). */
  @Column({ type: 'text' }) notice!: string;
  @StateDateColumn() dismissedAt!: string | null;
  @CreateDateColumn() createdAt!: string;
  @UpdateDateColumn() updatedAt!: string | null;
}
