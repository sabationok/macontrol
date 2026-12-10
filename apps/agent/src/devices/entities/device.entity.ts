import type { DevicePairingMode } from '@macontrol/contracts';
import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from '@my-nestjs-kit/sqlite';
import { WebSessionEntity } from '../../web-auth/entities/web-session.entity';

@Entity('devices')
export class DeviceEntity {
  @PrimaryGeneratedColumn() id!: number;
  /** sha256 токена пристрою; назовні не віддається (`DEVICE_PUBLIC_FIELDS`). */
  @Column({ type: 'text' }) tokenHash!: string;
  @Column({ type: 'text', nullable: true }) userAgent!: string | null;
  @Column({ type: 'text' }) createdAt!: string;
  @Column({ type: 'text', nullable: true }) lastSeenAt!: string | null;
  @Column({ type: 'text' }) via!: DevicePairingMode;
  /**
   * Публічний Ed25519-ключ пристрою (base64url), сполученого локально: ним підписано кожен шифрований канал.
   * null — пристрій з Tailscale або сполучений до шифрованого каналу (такий у LAN уже не відкриється).
   */
  @Column({ type: 'text', nullable: true }) publicKey!: string | null;

  @OneToMany(() => WebSessionEntity, (session) => session.device)
  webSessions?: WebSessionEntity[];
}
