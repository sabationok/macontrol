import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from '@my-nestjs-kit/sqlite';

/** Id події охорони, яку сервер уже записав (міграція `2026-12-10-023-guard-seen-events`). Зберігається останніх N. */
@Entity('guard_seen_events')
export class GuardSeenEventEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ type: 'text' }) eventId!: string;
  @CreateDateColumn() createdAt!: string;
}
