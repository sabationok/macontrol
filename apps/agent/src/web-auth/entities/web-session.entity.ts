import { Column, Entity, Index, ManyToOne, PrimaryColumn, StateDateColumn } from '@my-nestjs-kit/sqlite';
import type { EntryPoint } from '@macontrol/contracts';
import { DeviceEntity } from '../../devices/entities/device.entity';

@Entity('web_sessions')
@Index(['deviceId'], { name: 'web_sessions_device' })
export class WebSessionEntity {
  @PrimaryColumn({ type: 'text' }) id!: string;
  /** sha256 токена сесії. */
  @Column({ type: 'text' }) tokenHash!: string;
  @Column({ type: 'integer' }) deviceId!: number;
  @Column({ type: 'integer' }) idleMinutes!: number;
  @Column({ type: 'text' }) createdAt!: string;
  @Column({ type: 'text' }) lastActiveAt!: string;
  /** Точка входу, з якої зайшли (`EntryPoint`). */
  @Column({ type: 'text' }) entry!: EntryPoint;
  /** Лише для `web`: з'єднання `<type>.<provider>`, яким веб сягнув Mac. */
  @Column({ type: 'text', nullable: true }) connection!: string | null;
  @StateDateColumn() revokedAt!: string | null;

  @ManyToOne(() => DeviceEntity, { joinColumn: 'deviceId', onDelete: 'CASCADE' })
  device?: DeviceEntity | null;
}
