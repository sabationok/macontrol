import { Column, Entity, PrimaryGeneratedColumn, StateDateColumn } from '@my-nestjs-kit/sqlite';
import type { DebugChannel, DebugClientKind, DebugDirection, DebugRecordKind } from '@macontrol/contracts';

/** Запис журналу Debug: одне повідомлення, запит чи відповідь у каналі. Payload — уже без секретів і не більше 32 KB. */
@Entity('debug_records')
export class DebugRecordEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ type: 'integer' }) sessionId!: number;
  @Column({ type: 'text' }) at!: string;
  @Column({ type: 'text' }) client!: DebugClientKind;
  @Column({ type: 'text' }) direction!: DebugDirection;
  @Column({ type: 'text' }) channel!: DebugChannel;
  @Column({ type: 'text' }) kind!: DebugRecordKind;
  /** Роут, дія, тип повідомлення. */
  @Column({ type: 'text' }) name!: string;
  @Column({ type: 'text', nullable: true }) correlationId!: string | null;
  @Column({ type: 'integer', nullable: true }) status!: number | null;
  @Column({ type: 'integer', nullable: true }) durationMs!: number | null;
  /** Розмір payload до обрізання, байти. */
  @Column({ type: 'integer', nullable: true }) size!: number | null;
  @Column({ type: 'json', nullable: true }) payload!: unknown;
  /** Payload обрізано до 32 KB. */
  @StateDateColumn() truncatedAt!: string | null;
}
