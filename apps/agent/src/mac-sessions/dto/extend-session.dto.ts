import { HttpStatus } from '@nestjs/common';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';

/** Дозволені кроки кнопок «Додати»: хвилини. */
export const EXTEND_MINUTES = [15, 30, 60, 120] as const;
export type ExtendMinutes = (typeof EXTEND_MINUTES)[number];

/**
 * Параметри дії `extend` («Додати»): `minutes` — одне з 15 | 30 | 60 | 120. Інше значення — `INVALID_VALUE`, а не
 * рядок у журналі: клієнт бачить помилку. Валідація тут, а не в сервісі, бо черга сесій ковтає помилки команд.
 * «Минулий час» і «більше 24 год» для `extend` неможливі за побудовою: кінець лише зсувається вперед на крок із
 * дозволеного списку.
 */
export class ExtendSessionDto {
  private constructor(readonly minutes: ExtendMinutes) {}

  static parse(raw: unknown): ExtendSessionDto {
    const minutes = typeof raw === 'object' && raw !== null ? (raw as { minutes?: unknown }).minutes : undefined;
    if (typeof minutes !== 'number' || !(EXTEND_MINUTES as readonly number[]).includes(minutes)) {
      throw new AppException(API_ERROR_CODES.invalidValue, 'Можна додати лише 15, 30, 60 або 120 хв', HttpStatus.BAD_REQUEST);
    }
    return new ExtendSessionDto(minutes as ExtendMinutes);
  }
}
