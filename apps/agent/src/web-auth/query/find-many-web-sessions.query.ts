import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

export class FindManyWebSessionsQuery extends FindManyQueryBase {
  deviceId?: number;
  revoked?: boolean;
  entry?: string;
  /** Відкликані до цього часу або без руху з цього часу: кандидати на видалення. */
  staleBefore?: string;
}
