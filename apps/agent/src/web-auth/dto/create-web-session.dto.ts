import type { EntryPoint } from '@macontrol/contracts';
import type { WebSessionEntity } from '../entities/web-session.entity';

export class CreateWebSessionDto implements Pick<WebSessionEntity, 'id' | 'tokenHash' | 'deviceId' | 'idleMinutes' | 'entry' | 'connection' | 'createdAt' | 'lastActiveAt'> {
  id!: string;
  tokenHash!: string;
  deviceId!: number;
  idleMinutes!: number;
  entry!: EntryPoint;
  connection!: string | null;
  createdAt!: string;
  lastActiveAt!: string;
}
