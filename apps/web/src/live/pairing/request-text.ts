import type { DevicePairingRequest } from '@macontrol/contracts';

/** Хто просить: імʼя пристрою і, для «Сполучити кодом», код, який має збігтися з кодом на його екрані. */
export function requestText(request: DevicePairingRequest): string {
  const who = request.claimedBy ? `${request.name} · ${request.claimedBy.name}` : request.name;
  return request.code ? `${who}. Код на пристрої: ${request.code}` : who;
}
