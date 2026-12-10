/**
 * Як часто stage preview освіжає свою копію dev (owner, 2026-12-07: «щохвилини не треба… селектор 1, 5, 10 хв» і кнопка
 * «Оновити»). Спільне для сервера Vercel (`server/mock/dev-snapshot.vercel.ts`) і секції «Прев'ю» на «Налаштуваннях».
 */
export const SNAPSHOT_INTERVALS = [1, 5, 10] as const;
export type SnapshotInterval = (typeof SNAPSHOT_INTERVALS)[number];
export const DEFAULT_SNAPSHOT_INTERVAL: SnapshotInterval = 10;

/** `GET /api/mock/snapshot`: інтервал і коли копію востаннє примусово оновили (мс, null — ще ні). */
export interface SnapshotSettings {
  intervalMinutes: SnapshotInterval;
  refreshedAt: number | null;
}

/** `PUT /api/mock/snapshot`. */
export interface SnapshotSettingsBody {
  intervalMinutes: SnapshotInterval;
}

export function isSnapshotInterval(value: unknown): value is SnapshotInterval {
  return SNAPSHOT_INTERVALS.includes(value as SnapshotInterval);
}
