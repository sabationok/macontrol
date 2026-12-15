/** Джерела даних Keepers (`keepers.<name>`): списки й лічильники секцій лише за запитом вузла, не в стейті. */
export const KEEPERS_DATA = { apps: 'apps', others: 'others', rules: 'rules' } as const;
export type KeepersDataName = (typeof KEEPERS_DATA)[keyof typeof KEEPERS_DATA];

export function keepersDataSource(name: KeepersDataName): string {
  return `keepers.${name}`;
}
