/** Місце для події чи команди: особистий чат або тема у групі. */
export type MessagingPlace = 'chat' | 'topic';

/** Подія модуля. Початкове значення перемикача задається окремо для кожного дозволеного місця. */
export interface MessagingEventDef {
  id: string;
  label: string;
  importance?: 'low' | 'normal' | 'high';
  places: MessagingPlace[];
  defaults?: Partial<Record<MessagingPlace, boolean>>;
}

/** Вхідна команда без початкового слеша. */
export interface MessagingCommandDef {
  name: string;
  label: string;
  places: MessagingPlace[];
}

/** Власна тема модуля у групі. */
export interface MessagingTopicDef {
  title: string;
  icon?: string;
}

/** Що модуль пропонує каналам повідомлень. Без власної теми використовується загальна. */
export interface ModuleMessaging {
  events?: MessagingEventDef[];
  commands?: MessagingCommandDef[];
  topic?: MessagingTopicDef;
}
