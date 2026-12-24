import type { DevicePairingAnswerBody, DevicePairingApprovals } from '@macontrol/contracts';
import { callAgent } from './agent-api';

const BASE = '/api/devices/approvals';

/** «Це ви?» з Web UI: запити нових пристроїв і посилання для сполучення; право відповідати вирішує сервер. */
export const approvalsApi = {
  get: () => callAgent<DevicePairingApprovals>(BASE),
  answer: (requestId: string, approve: boolean) =>
    callAgent<{ answered: true }>(`${BASE}/${encodeURIComponent(requestId)}`, { method: 'POST', body: JSON.stringify({ approve } satisfies DevicePairingAnswerBody) }),
  resetCodes: () => callAgent<DevicePairingApprovals>(`${BASE}/codes/reset`, { method: 'POST', body: '{}' }),
};

/** Шлях стейту з id запитів, що чекають відповіді (`webui.view.approvals.pending`): зміна — знак узяти знімок. */
export const PENDING_PATH = 'webui.view.approvals.pending';
