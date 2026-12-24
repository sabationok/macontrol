import type { DevicePairingAnswerBody } from '@macontrol/contracts';

/** Тіло `POST /api/devices/approvals/:requestId`: «Дозволити» (`true`) чи «Відхилити» (`false`). */
export class PairingAnswerDto implements DevicePairingAnswerBody {
  approve!: boolean;
}
