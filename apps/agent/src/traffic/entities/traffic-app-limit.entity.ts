import { Column, CreateDateColumn, DeleteDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from '@nest-kit/sqlite';

/**
 * Денний ліміт програми. Серед живих рядків програма одна: частковий унікальний індекс з міграції
 * `2026-12-07-012-traffic-app-limits`. Знятий ліміт — `deletedAt`.
 */
@Entity('traffic_app_limits')
export class TrafficAppLimitEntity {
  @PrimaryGeneratedColumn() id!: number;
  /** Назва програми, як у статистиці (`traffic.apps`). */
  @Column({ type: 'text' }) app!: string;
  @Column({ type: 'integer' }) limitMb!: number;
  @CreateDateColumn() createdAt!: string;
  @UpdateDateColumn() updatedAt!: string | null;
  @DeleteDateColumn() deletedAt!: string | null;
}
