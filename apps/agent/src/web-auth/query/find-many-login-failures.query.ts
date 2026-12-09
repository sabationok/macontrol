import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

export class FindManyLoginFailuresQuery extends FindManyQueryBase {
  deviceId?: number;
  /** Спроби після цього часу: ті, що в поточному вікні ліміту. */
  failedAfter?: string;
  /** Спроби до цього часу: вийшли з вікна, кандидати на видалення. */
  failedBefore?: string;
}
