import type { UiEvent } from '@macontrol/contracts';

type Plain = Record<string, unknown>;

const isObject = (value: unknown): value is Plain =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isPrimitive = (value: unknown): value is string | number | boolean =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

/** Чернетка сесії з дією старту: не більше стількох значень. */
const MAX_DRAFT = 64;

const isSettingChange = (change: unknown): boolean =>
  isObject(change) && typeof change.module === 'string' && typeof change.key === 'string' && isPrimitive(change.value);

/** Перевіряє форму події з Web UI; саме значення перевіряє модуль за описом налаштування. */
export function isUiEvent(body: unknown): body is UiEvent {
  if (!isObject(body)) return false;
  if (body.type === 'action') {
    const action = body.action;
    const value = body.value;
    return (
      isObject(action) &&
      typeof action.module === 'string' &&
      typeof action.name === 'string' &&
      (action.params === undefined || (isObject(action.params) && Object.values(action.params).every(isPrimitive))) &&
      (value === undefined || (Array.isArray(value) && value.length <= MAX_DRAFT && value.every(isSettingChange)))
    );
  }
  if (body.type === 'setting') return isSettingChange(body.change);
  return false;
}
