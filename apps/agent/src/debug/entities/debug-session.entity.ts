import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, StateDateColumn } from '@my-nestjs-kit/sqlite';
import type { DebugSessionClient } from '@macontrol/contracts';

/**
 * Сесія Debug: поки вона діє (`stoppedAt` порожній і `endsAt` попереду), сервер пише в журнал те, що отримав і надіслав
 * клієнтам її виду. Вмикає й вимикає власник дією з Mac чи локального Web UI; TTL обовʼязковий.
 */
@Entity('debug_sessions')
export class DebugSessionEntity {
  @PrimaryGeneratedColumn() id!: number;
  /** Вид клієнта або `all`. */
  @Column({ type: 'text' }) clientKind!: DebugSessionClient;
  /** Конкретний клієнт (пристрій, чат); null — усі цього виду. */
  @Column({ type: 'text', nullable: true }) clientId!: string | null;
  /** Хто ввімкнув: джерело дії (`mac`, `web`). */
  @Column({ type: 'text', nullable: true }) userId!: string | null;
  /** Що писати: `http`, `realtime`, `state`, `actions`, `errors`. */
  @Column({ type: 'json' }) scopes!: string[];
  @Column({ type: 'text' }) startedAt!: string;
  @Column({ type: 'text' }) endsAt!: string;
  @StateDateColumn() stoppedAt!: string | null;
  @CreateDateColumn() createdAt!: string;
}
