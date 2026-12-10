/** Ключі reflect-metadata для `@Bot`, `@BotAction`, `@BotScreen`. */
export const BOT_METADATA = 'bot:class';
export const BOT_ACTION_METADATA = 'bot:action';
/** Захист дії власником (`@BotAction(name, { touchId })`): текст причини для вікна Touch ID. */
export const BOT_ACTION_TOUCH_ID_METADATA = 'bot:action:touchId';
export const BOT_SCREEN_METADATA = 'bot:screen';

/** Тип виклику в `ExecutionContext.getType()`: поруч з 'http' | 'ws' | 'rpc'. */
export const BOT_CONTEXT_TYPE = 'bot';
