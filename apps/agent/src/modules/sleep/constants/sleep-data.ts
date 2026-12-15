/** Джерела даних Sleeper (`sleep.<name>`): список лише за запитом вузла, не в стейті. */
export const SLEEP_DATA = { history: 'history' } as const;
export type SleepDataName = (typeof SLEEP_DATA)[keyof typeof SLEEP_DATA];

export function sleepDataSource(name: SleepDataName): string {
  return `sleep.${name}`;
}
