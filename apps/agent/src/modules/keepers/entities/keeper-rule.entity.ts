import { Column, CreateDateColumn, DeleteDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from '@my-nestjs-kit/sqlite';
import type { KeeperRuleOrigin, KeeperRuleValue } from '../types/keeper-rule.types';

/**
 * Правило програми в Keepers. Серед живих рядків програма одна: частковий унікальний індекс з міграції
 * `2026-12-07-014-keepers`. Прибране правило — `deletedAt`. «З дозволом» на сторінці «Програми» — живі `allow`.
 */
@Entity('keeper_rules')
export class KeeperRuleEntity {
  @PrimaryGeneratedColumn() id!: number;
  /** Ключ програми: назва чи bundle id у нижньому регістрі (`keeperAppKey`). */
  @Column({ type: 'text' }) app!: string;
  /** Як показувати: як назвала себе програма або як вписав власник. */
  @Column({ type: 'text' }) title!: string;
  @Column({ type: 'text' }) rule!: KeeperRuleValue;
  /** Найдовше тримати на один запит, хв; null — як «Найдовше тримати» в налаштуваннях. */
  @Column({ type: 'integer', nullable: true }) maxHoldMinutes!: number | null;
  @Column({ type: 'text' }) origin!: KeeperRuleOrigin;
  @CreateDateColumn() createdAt!: string;
  @UpdateDateColumn() updatedAt!: string | null;
  @DeleteDateColumn() deletedAt!: string | null;
}
