import { minutesUntil } from '../../helpers/minutes-until';
import type { ModuleContext } from '../../types/module-manifest';

/**
 * Що запустить «Старт» зараз: хвилини за вкладкою «Період» (діючі для сесії: чернетка або значення за замовчуванням
 * для поточного живлення) або до часу з вкладки «Час».
 */
export function plannedMinutes(ctx: ModuleContext, now: Date): number {
  return ctx.setting<string>('draft.mode') === 'until'
    ? minutesUntil(ctx.setting<string>('draft.until'), now)
    : ctx.sessionSetting<number>('minutes');
}
