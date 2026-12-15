import type { StatGranularity } from '@macontrol/contracts';
import type { StatIncrement } from '../types/stat-bucket.types';

/** Миттєві значення в одній одиниці на namespace. */
export class StatGaugeSample implements Omit<StatIncrement, 'metrics'> {
  namespace!: string;
  subjectType?: string;
  subjectId?: string | null;
  seriesKey?: string;
  granularities?: StatGranularity[];
  at?: Date;
  values!: Record<string, number>;
}
