import type { MemoryEventEntity } from '../entities/memory-event.entity';

export class CreateMemoryEventDto implements Omit<MemoryEventEntity, 'id'> {
  occurredAt!: string;
  kind!: MemoryEventEntity['kind'];
  pressure!: MemoryEventEntity['pressure'];
  appTitle!: string | null;
  appBytes!: number | null;
  note!: string | null;
}
