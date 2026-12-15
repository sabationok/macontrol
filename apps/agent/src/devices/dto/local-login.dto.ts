import type { DeviceLocalLoginBody } from '@macontrol/contracts';

/** Тіло входу паролем з браузера на цьому Mac. */
export class LocalLoginDto implements DeviceLocalLoginBody {
  password!: string;
}
