import type { WebhookType } from '@macontrol/contracts';
import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

export class FindManyWebhooksQuery extends FindManyQueryBase {
  type?: WebhookType;
  disabled?: boolean;
}
