import { Column, Entity, Index, PrimaryGeneratedColumn } from '@my-nestjs-kit/sqlite';
import type { MemoryEventKind } from '../types/memory-event.types';
import type { MemoryPressure } from '../types/memory-sample.types';

/** Подія «Памʼяті» для сторінки «Історія»: зміна тиску, попередження, закриття програми. */
@Entity('memory_events')
@Index(['occurredAt'], { name: 'memory_events_at' })
export class MemoryEventEntity {
  @PrimaryGeneratedColumn() id!: number;
  /** ISO. */
  @Column({ type: 'text' }) occurredAt!: string;
  @Column({ type: 'text' }) kind!: MemoryEventKind;
  /** Тиск на момент події. */
  @Column({ type: 'text' }) pressure!: MemoryPressure;
  /** Найбільша програма на момент події (або закрита); null — немає. */
  @Column({ type: 'text', nullable: true }) appTitle!: string | null;
  @Column({ type: 'integer', nullable: true }) appBytes!: number | null;
  /** Підпис під подією: «попередження надіслано», «закрито з Web UI», «після 25 хв жовтого». */
  @Column({ type: 'text', nullable: true }) note!: string | null;
}
