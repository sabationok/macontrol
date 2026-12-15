import type { WebLoginBody, WebSessionIdleMinutes } from '@macontrol/contracts';

/** Тіло `POST /api/auth/login`: підпис challenge (`v1.<id>.<підпис>`) і таймаут сесії. */
export class WebLoginDto implements WebLoginBody {
  proof!: string;
  idleMinutes!: WebSessionIdleMinutes;
}
