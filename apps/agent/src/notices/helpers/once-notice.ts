import { noticeDismissAction } from '@macontrol/contracts';
import type { UiNotice } from '@macontrol/contracts';

/** Поля одноразового сповіщення: `once` і хрестик, що шле `notices.dismiss`. Закрите клієнт не малює зі стейту. */
export function onceNotice(once: string): Pick<UiNotice, 'once' | 'dismiss'> {
  return { once, dismiss: noticeDismissAction(once) };
}
