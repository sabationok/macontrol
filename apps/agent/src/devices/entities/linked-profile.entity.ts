import { Column, Entity, Index, PrimaryGeneratedColumn, StateDateColumn } from '@my-nestjs-kit/sqlite';

import type { PairingAdapter } from '../types/pairing-adapter.types';

@Entity('linked_profiles')
@Index(['adapter', 'externalId'], { unique: true })
export class LinkedProfileEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ type: 'text' }) adapter!: PairingAdapter;
  @Column({ type: 'integer' }) externalId!: number;
  @Column({ type: 'text', nullable: true }) username!: string | null;
  @Column({ type: 'text' }) name!: string;
  @Column({ type: 'text' }) firstSeenAt!: string;
  @Column({ type: 'text' }) lastSeenAt!: string;
  @StateDateColumn() blockedAt!: string | null;
}
