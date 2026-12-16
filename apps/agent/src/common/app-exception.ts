import { HttpStatus } from '@nestjs/common';
import type { AppNextStep } from '@macontrol/contracts';
import { PROTECTION_ERROR_CODES } from '@macontrol/channel';

export const API_ERROR_CODES = {
  unauthorized: 'UNAUTHORIZED',
  /** Код сполучення прострочений або недійсний. */
  pairingExpired: 'PAIRING_EXPIRED',
  /** Потрібен вхід паролем (або сполучення): відповідь несе `next`. */
  authRequired: 'AUTH_REQUIRED',
  /** Пароль Web UI не задано в «Ключах аппки» на Mac. */
  passwordNotSet: 'PASSWORD_NOT_SET',
  invalidPassword: 'INVALID_PASSWORD',
  /** Захищена дія без підтвердження власника (Touch ID): спершу `prove`, потім форма з `proof`. */
  ownerProofRequired: 'OWNER_PROOF_REQUIRED',
  tooManyAttempts: 'TOO_MANY_ATTEMPTS',
  /** Запит із чужого сайту (Origin не наш) на роут із кукі. */
  forbiddenOrigin: 'FORBIDDEN_ORIGIN',
  /** Tailscale: запит не від власника tailnet. */
  untrustedNetwork: 'UNTRUSTED_NETWORK',
  invalidCommand: 'INVALID_COMMAND',
  /** Значення параметра дії поза дозволеним (хвилини «Додати», час `HH:MM`). */
  invalidValue: 'INVALID_VALUE',
  /** Немає такої сторінки UI (модуль вимкнено, стара адреса). */
  pageNotFound: 'PAGE_NOT_FOUND',
  /** Немає такого джерела даних (модуль вимкнено, чужий scope, стара адреса). */
  dataNotFound: 'DATA_NOT_FOUND',
  macOffline: 'MAC_OFFLINE',
  /** Агента вимкнено на Mac: Telegram і веб не керують, сервер працює. */
  agentDisabled: 'AGENT_DISABLED',
  /** Команду цієї групи заборонено з каналу, яким вона прийшла (сторінка «Безпека» на Mac). */
  channelForbidden: 'CHANNEL_FORBIDDEN',
  /** Запис із Web UI в режимі прев'ю (заголовок `x-macontrol-preview`): сервер лише читає. */
  previewReadonly: 'PREVIEW_READONLY',
  /** Пристрій сполучено без «Керування»: він лише читає (перемикач на Mac). */
  deviceViewOnly: 'DEVICE_VIEW_ONLY',
  /** Захист LAN-запитів (`docs/lan-channel-spec.md`): коди спільні з клієнтом, тому з пакета каналу. */
  signatureRequired: PROTECTION_ERROR_CODES.signatureRequired,
  encryptionRequired: PROTECTION_ERROR_CODES.encryptionRequired,
  /** Час, ключ, nonce, підпис або шифр не пройшли: без подробиць. */
  protectionInvalid: PROTECTION_ERROR_CODES.invalid,
  internal: 'INTERNAL',
} as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];

/** Свідома помилка API з кодом. */
export class AppException extends Error {
  constructor(
    readonly innerCode: ApiErrorCode,
    message: string,
    readonly status: HttpStatus = HttpStatus.BAD_REQUEST,
    /** Що клієнту робити далі (крок, а не сторінка). */
    readonly next?: AppNextStep,
  ) {
    super(message);
  }
}
