import { HttpStatus } from '@nestjs/common';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Параметри дії `endAt` («До»): `value` — час доби `HH:MM` (24 години). Інше — `INVALID_VALUE`, клієнт бачить помилку.
 * Валідація тут, а не в сервісі, бо черга сесій ковтає помилки команд.
 * «Минулий час» і «більше 24 год» неможливі за побудовою: `nextOccurrence` завжди дає час у проміжку
 * (зараз, зараз + 24 год] — сьогодні, якщо він ще попереду, інакше завтра. Це рішення, а не недогляд.
 */
export class EndAtSessionDto {
  private constructor(readonly value: string) {}

  static parse(raw: unknown): EndAtSessionDto {
    const value = typeof raw === 'object' && raw !== null ? (raw as { value?: unknown }).value : undefined;
    if (typeof value !== 'string' || !CLOCK.test(value)) {
      throw new AppException(API_ERROR_CODES.invalidValue, 'Введіть час у форматі HH:MM', HttpStatus.BAD_REQUEST);
    }
    return new EndAtSessionDto(value);
  }
}
