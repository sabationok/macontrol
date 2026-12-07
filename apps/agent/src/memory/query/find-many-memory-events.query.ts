import { FindManyQueryBase } from '@nest-kit/sqlite';

export class FindManyMemoryEventsQuery extends FindManyQueryBase {
  /** Події до цього часу: старші за строк зберігання, кандидати на видалення. */
  occurredBefore?: string;
}
