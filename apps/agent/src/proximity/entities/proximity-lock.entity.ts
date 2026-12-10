import { Column, Entity, Index, PrimaryGeneratedColumn } from '@my-nestjs-kit/sqlite';

/** Одне блокування Mac модулем «Поруч»: пристрій був далеко довше за затримку. */
@Entity('proximity_locks')
@Index(['lockedAt'], { name: 'proximity_locks_at' })
export class ProximityLockEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ type: 'text' }) lockedAt!: string;
  /** Назва пристрою на момент блокування; null — невідома. */
  @Column({ type: 'text', nullable: true }) deviceName!: string | null;
}
