import { Column, Entity, PrimaryGeneratedColumn } from '@my-nestjs-kit/sqlite';
import type { WebHostId } from '../types/web-host.types';

@Entity('web_clients')
export class WebClientEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ type: 'text' }) webId!: string;
  @Column({ type: 'text' }) host!: WebHostId;
  @Column({ type: 'text' }) label!: string;
  @Column({ type: 'text', nullable: true }) address!: string | null;
  @Column({ type: 'text' }) publicKey!: string;
  @Column({ type: 'text' }) createdAt!: string;
  @Column({ type: 'text', nullable: true }) revokedAt!: string | null;
}
