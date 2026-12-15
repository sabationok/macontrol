import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

export class FindManyTelegramNoticeSentQuery extends FindManyQueryBase {
  /** Записи, надіслані до цього часу: старші за будь-яке вікно, кандидати на видалення. */
  sentBefore?: string;
}
