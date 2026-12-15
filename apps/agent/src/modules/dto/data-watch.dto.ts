import { HttpStatus } from '@nestjs/common';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';

const MAX_SOURCES = 64;
/** Id клієнта живого каналу: його вигадує клієнт (`GET /api/ui/live?client=<id>`), сервер лише порівнює. */
export const WATCH_CLIENT_ID = /^[A-Za-z0-9_-]{8,64}$/;
/** Id джерела: `<module>.<name>`. */
const SOURCE_ID = /^[a-z][A-Za-z0-9_.-]{0,63}$/;

/** Список джерел з `data.watch` / `data.unwatch` (сокет і HTTP). */
export function parseSources(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length > MAX_SOURCES || raw.some((id) => typeof id !== 'string' || !SOURCE_ID.test(id))) {
    throw new AppException(API_ERROR_CODES.invalidCommand, 'Bad data sources', HttpStatus.BAD_REQUEST);
  }
  return raw as string[];
}

/** `POST /api/ui/live/watch` і `/unwatch`: клієнт живого каналу (Web UI) і джерела його видимих вузлів. */
export class DataWatchDto {
  private constructor(
    readonly client: string,
    readonly sources: string[],
  ) {}

  static parse(raw: unknown): DataWatchDto {
    const body = raw && typeof raw === 'object' ? (raw as { client?: unknown; sources?: unknown }) : {};
    if (typeof body.client !== 'string' || !WATCH_CLIENT_ID.test(body.client)) {
      throw new AppException(API_ERROR_CODES.invalidCommand, 'Bad client id', HttpStatus.BAD_REQUEST);
    }
    return new DataWatchDto(body.client, parseSources(body.sources));
  }
}
