import type { ConnectionProviderStatus, ConnectionType } from '@macontrol/contracts';

/** Що провайдер заявляє про себе: реєстр читає декларацію модуля. */
export interface ConnectionProviderDeclaration {
  id: string;
  label: string;
  description: string;
  /** Які типи з'єднань він дає. */
  types: readonly ConnectionType[];
  /** Стан цього типу в провайдера зараз: пілюля і один рядок. */
  status(type: ConnectionType): ConnectionProviderStatus;
}
