import { FindManyQueryBase } from '@nest-kit/sqlite';

export class FindManyProximityLocksQuery extends FindManyQueryBase {
  /** Блокування після цього часу: ті, що в періоді статистики. */
  lockedAfter?: string;
  /** Блокування до цього часу: старші за строк зберігання, кандидати на видалення. */
  lockedBefore?: string;
}
