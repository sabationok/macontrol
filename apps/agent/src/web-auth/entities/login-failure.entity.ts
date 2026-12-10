import { Column, Entity, Index, ManyToOne, PrimaryGeneratedColumn } from '@my-nestjs-kit/sqlite';
import { DeviceEntity } from '../../devices/entities/device.entity';

/** Хибна спроба пароля Web UI з пристрою. Ліміт спроб рахується за ними, тож переживає рестарт агента. */
@Entity('web_login_failures')
@Index(['deviceId', 'failedAt'], { name: 'web_login_failures_device' })
export class LoginFailureEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ type: 'integer' }) deviceId!: number;
  @Column({ type: 'text' }) failedAt!: string;

  @ManyToOne(() => DeviceEntity, { joinColumn: 'deviceId', onDelete: 'CASCADE' })
  device?: DeviceEntity | null;
}
