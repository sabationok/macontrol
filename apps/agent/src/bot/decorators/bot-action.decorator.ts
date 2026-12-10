import { SetMetadata } from '@nestjs/common';
import { BOT_ACTION_METADATA, BOT_ACTION_TOUCH_ID_METADATA } from '../constants/bot-metadata';

/** Опції дії. `touchId` — дія захищена власником: без підтвердження Touch ID роутер її не запускає; рядок — причина у вікні. */
export interface BotActionOptions {
  touchId?: string;
}

/**
 * Дія namespace, як `@SubscribeMessage`. Її викликає і кнопка Telegram, і кнопка SDUI. Захист власника
 * оголошується тут, а не в хендлері: роутер сам вимагає підтвердження (див. `BotRouterService.action`).
 */
export const BotAction = (name: string, options: BotActionOptions = {}): MethodDecorator => (target, key, descriptor) => {
  SetMetadata(BOT_ACTION_METADATA, name)(target, key, descriptor);
  if (options.touchId) SetMetadata(BOT_ACTION_TOUCH_ID_METADATA, options.touchId)(target, key, descriptor);
};
