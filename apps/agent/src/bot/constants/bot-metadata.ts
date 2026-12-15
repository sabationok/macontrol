/** Ключі reflect-metadata для `@Bot`, `@BotAction`, `@BotScreen`. */
export const BOT_METADATA = 'bot:class';
export const BOT_ACTION_METADATA = 'bot:action';
export interface BotActionMetadata {
  name: string;
  /** Причина для вікна Touch ID. */
  touchId?: string;
}
export const BOT_SCREEN_METADATA = 'bot:screen';

/** Тип виклику в `ExecutionContext.getType()`: поруч з 'http' | 'ws' | 'rpc'. */
export const BOT_CONTEXT_TYPE = 'bot';
