import type { AgentError } from './agent-api';

export type PairingFailure = { code?: string; status?: number; message?: string };

export const PAIRING_EXPIRED = { code: 'PAIRING_EXPIRED' } as const;

export function toPairingFailure(error: unknown): PairingFailure {
  if (!(error instanceof Error)) return {};
  const { code, status, message } = error as Partial<AgentError>;
  return { code, status, message };
}
