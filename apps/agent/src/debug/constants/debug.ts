import { DEBUG_MODULE } from '@macontrol/contracts';

export { DEBUG_MODULE };

/** Сесія Debug без явної тривалості — година; довше доби не буває (скіл `debug-mode`). */
export const DEBUG_DEFAULT_TTL_MINUTES = 60;
export const DEBUG_MAX_TTL_MINUTES = 24 * 60;
/** Payload запису не більше стільки байтів: далі голова і `truncatedAt`. */
export const DEBUG_PAYLOAD_MAX_BYTES = 32 * 1024;
/** Записів на сесію не більше: далі сервер перестає писати цю сесію. */
export const DEBUG_RECORDS_PER_SESSION = 5000;
/** Записи старші за 7 днів видаляє періодична чистка. */
export const DEBUG_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
export const DEBUG_CLEANUP_EVERY_MS = 60 * 60 * 1000;
/** Черга записів скидається в БД раз на секунду. */
export const DEBUG_FLUSH_EVERY_MS = 1000;
/** Скільки останніх записів іде в стейт сторінки «Події» і скільки байтів payload кожного там. */
export const DEBUG_LIVE_RECORDS = 100;
export const DEBUG_LIVE_PAYLOAD_BYTES = 4 * 1024;
/** Стейт аудиторій на сторінці «Стейт» оновлюється не частіше. */
export const DEBUG_AUDIENCES_EVERY_MS = 5000;
