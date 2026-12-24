import type { BotNamespace } from '../../../../bot';
import type { MessagingPlace } from '../../../../modules/types/module-messaging';

/** One command of the bot: the single shape the menu, `/start` and the settings page all render. */
export interface BotCommandEntry {
  moduleId: string;
  /** Carries the effective `command` / `description`. */
  namespace: BotNamespace;
  /** Command name without the slash; absent when the module is reachable only by buttons. */
  name?: string;
  label: string;
  places?: MessagingPlace[];
}
