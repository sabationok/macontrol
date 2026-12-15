import { HttpStatus } from '@nestjs/common';
import type { UiDataQuery } from '@macontrol/contracts';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';

const MAX_KEYS = 16;
const MAX_VALUE_LENGTH = 128;
/** Ключ запиту: ім'я фільтра (`period`, `app.id`). */
const KEY = /^[a-z][A-Za-z0-9_.-]{0,31}$/;

/**
 * Запит даних джерела: з рядка запиту `GET /api/ui/data/:source?…` (значення — рядки) або з `data.get` на сокеті
 * (рядки, числа, прапорці). Чужий ввід: обмежені кількість ключів, ім'я і довжина значення; зайве — `INVALID_COMMAND`.
 */
export class DataQueryDto {
  private constructor(readonly values: UiDataQuery) {}

  static parse(raw: unknown): DataQueryDto {
    if (raw === undefined || raw === null) return new DataQueryDto({});
    if (typeof raw !== 'object' || Array.isArray(raw)) throw DataQueryDto._invalid('Query must be an object');
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length > MAX_KEYS) throw DataQueryDto._invalid('Too many query keys');
    const values: UiDataQuery = {};
    for (const [key, value] of entries) {
      if (!KEY.test(key)) throw DataQueryDto._invalid(`Bad query key ${key.slice(0, 40)}`);
      const valid =
        (typeof value === 'string' && value.length <= MAX_VALUE_LENGTH) || (typeof value === 'number' && Number.isFinite(value)) || typeof value === 'boolean';
      if (!valid) throw DataQueryDto._invalid(`Bad query value for ${key}`);
      values[key] = value as string | number | boolean;
    }
    return new DataQueryDto(values);
  }

  private static _invalid(message: string): AppException {
    return new AppException(API_ERROR_CODES.invalidCommand, message, HttpStatus.BAD_REQUEST);
  }
}
