import type { DebugChannel, DebugClientKind, DebugDirection, DebugRecordKind } from '@macontrol/contracts';

/** Що рекордер каналу передає в журнал. Payload — як є: редагування секретів і обрізання робить журнал. */
export class DebugRecordInputDto {
  client!: DebugClientKind;
  channel!: DebugChannel;
  direction!: DebugDirection;
  kind!: DebugRecordKind;
  name!: string;
  correlationId?: string | null;
  status?: number | null;
  durationMs?: number | null;
  payload?: unknown;
  /** Тіло не писати зовсім (маршрути входу, сполучення). */
  omitPayload?: boolean;
}
