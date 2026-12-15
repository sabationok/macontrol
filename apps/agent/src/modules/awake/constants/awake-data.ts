/** Джерела даних Awake (`awake.<name>`): списки лише за запитом вузла, не в стейті. */
export const AWAKE_DATA = { history: 'history', log: 'log' } as const;
export type AwakeDataName = (typeof AWAKE_DATA)[keyof typeof AWAKE_DATA];

export function awakeDataSource(name: AwakeDataName): string {
  return `awake.${name}`;
}
