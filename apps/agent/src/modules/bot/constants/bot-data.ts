/** Джерела даних Агента (`bot.<name>`): журнал лише за запитом вузла, не в стейті. */
export const BOT_DATA = { journal: 'journal' } as const;
export type BotDataName = (typeof BOT_DATA)[keyof typeof BOT_DATA];

export function botDataSource(name: BotDataName): string {
  return `bot.${name}`;
}
