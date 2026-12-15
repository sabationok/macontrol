/** Джерела даних Debug (`debug.<name>`): записи журналу і стейт аудиторій лише за запитом вузла, не в стейті. */
export const DEBUG_DATA = { recordsLocal: 'records.local', recordsMac: 'records.mac', audiencesLocal: 'audiences.local', audiencesAll: 'audiences.all' } as const;
export type DebugDataName = (typeof DEBUG_DATA)[keyof typeof DEBUG_DATA];

export function debugDataSource(name: DebugDataName): string {
  return `debug.${name}`;
}
