/** Подія пароля Web UI: змінено на Mac або пристрій вичерпав ліміт спроб. */
export type PasswordEvent = { type: 'changed' } | { type: 'locked'; deviceId: number; failures: number };
