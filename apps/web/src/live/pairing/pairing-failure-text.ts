import type { PairingFailure } from './pairing-failure';

const address = {
  label: 'Ця адреса не для сполучення',
  footer: 'Сюди заходять лише через Tailscale. На цьому Mac відкрий Web UI з меню MaControl.',
};

const TEXT: Readonly<Record<string, { label: string; footer: string }>> = {
  PAIRING_EXPIRED: {
    label: 'Код застарів',
    footer: 'Код діє дві хвилини і лише раз. Візьми новий код або відскануй QR у MaControl на Mac → «Пристрої».',
  },
  UNTRUSTED_NETWORK: address,
  FORBIDDEN_ORIGIN: address,
  'UNAUTHORIZED:403': {
    label: 'Нові пристрої тут вимкнені',
    footer: 'Дозволь нові пристрої на Mac у «Пристроях» або зайди іншим шляхом.',
  },
  TOO_MANY_ATTEMPTS: {
    label: 'Забагато спроб',
    footer: 'Зачекай хвилину й візьми новий код.',
  },
  MAC_OFFLINE: {
    label: 'Mac недоступний',
    footer: 'Перевір, що MaControl працює і пристрій у тій самій мережі.',
  },
};

export function pairingFailureText(failure: PairingFailure | null): { label: string; footer?: string } {
  const { code, status, message } = failure ?? {};
  const reason = code === 'UNAUTHORIZED' ? `${code}:${status}` : code;
  if (reason && Object.prototype.hasOwnProperty.call(TEXT, reason)) return TEXT[reason];
  if (!status) return TEXT.MAC_OFFLINE;
  return { label: 'Не вдалося сполучити', footer: message };
}
