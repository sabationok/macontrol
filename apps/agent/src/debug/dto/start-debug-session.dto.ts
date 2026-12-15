import type { DebugSessionClient } from '@macontrol/contracts';

/** Увімкнути Debug: для якого клієнта, на скільки хвилин (без — година) і хто ввімкнув. */
export class StartDebugSessionDto {
  clientKind!: DebugSessionClient;
  clientId?: string | null;
  userId?: string | null;
  scopes?: string[];
  minutes?: number;
}
