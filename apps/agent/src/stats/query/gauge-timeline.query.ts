import type { StatGranularity } from '@macontrol/contracts';
import type { StatFilter } from '../types/stat-bucket.types';

export class GaugeTimelineQuery implements StatFilter {
  namespace!: string;
  subjectType?: string;
  subjectId?: string | null;
  seriesKey?: string;
  granularity!: StatGranularity;
  from!: Date;
  to!: Date;
  value!: string;
}
