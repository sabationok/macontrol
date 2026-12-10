import type { ChannelHelloBody } from '@macontrol/channel';

/** Тіло `POST /api/channel/hello`: одноразовий ключ браузера і, для сполученого пристрою, його підпис. */
export class ChannelHelloDto implements ChannelHelloBody {
  e!: string;
  d?: number;
  sig?: string;
}
