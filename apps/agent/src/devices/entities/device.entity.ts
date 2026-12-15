import type { DevicePairingMode } from '@macontrol/contracts';
import { Column, Entity, OneToMany, PrimaryGeneratedColumn, StateDateColumn } from '@my-nestjs-kit/sqlite';
import type { PairingAdapter } from '../types/pairing-adapter.types';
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
  /** Своя назва, коли User-Agent її не дає: вхід паролем з браузера на цьому Mac. */
  @Column({ type: 'text', nullable: true }) label!: string | null;

  @StateDateColumn() controlAllowedAt!: string | null;
  @Column({ type: 'text' }) pairedBy!: 'mac' | 'local' | PairingAdapter;
  @Column({ type: 'integer', nullable: true }) externalId!: number | null;
  /** Перевизначення «Сесії» для пристрою; null — налаштування входу точки. */
  @Column({ type: 'integer', nullable: true }) idleMinutes!: number | null;
  @Column({ type: 'integer', nullable: true }) rememberMinutes!: number | null;
  /**
   * Публічний Ed25519-ключ пристрою (base64url), сполученого локально: ним підписано кожен шифрований канал.
   * null — пристрій з Tailscale або сполучений до шифрованого каналу (такий у LAN уже не відкриється).
   */
  @Column({ type: 'text', nullable: true }) publicKey!: string | null;

  @OneToMany(() => WebSessionEntity, (session) => session.device)
  webSessions?: WebSessionEntity[];
}
