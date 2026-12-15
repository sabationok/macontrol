import type { BotButton } from '../../bot';

interface ModuleNotification {
  source: string;
  type: string;
  title: string;
  body?: string;
  fields: Record<string, string | number>;
  buttons?: BotButton[][];
  dedupe?: { key: string; windowSec: number };
}

/** A module's notification request. Delivery and settings belong to the subscriber. */
export class ModuleNotifyEvent {
  static readonly type = 'module.notify';

  readonly source: string;
  readonly type: string;
  readonly text: string;
  readonly body?: string;
  readonly fields: ModuleNotification['fields'];
  readonly buttons?: ModuleNotification['buttons'];
  readonly dedupe?: ModuleNotification['dedupe'];

  constructor(notification: ModuleNotification) {
    this.source = notification.source;
    this.type = notification.type;
    this.text = notification.title;
    this.body = notification.body;
    this.fields = notification.fields;
    this.buttons = notification.buttons;
    this.dedupe = notification.dedupe;
  }
}
