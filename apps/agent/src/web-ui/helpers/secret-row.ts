import type { SecretSource, UiMenuItem, UiStatusBadge, UiTag } from '@macontrol/contracts';
import type { SecretTimes } from '../../secrets/services/app-secrets';
import { menuItem } from '../../modules/helpers/menu-item';
import { MIN_PASSWORD_LENGTH } from '../../web-auth';
import { MAC_ONLY_HINT } from '../constants/web-ui';
import { formatWhen } from './format-when';
import { webUiAction } from './web-ui-action';

/** Підпис джерела секрета: чіп у рядку, лише коли значення є. */
export const SOURCE_LABEL: Record<Exclude<SecretSource, null>, string> = {
  env: 'з process.env',
  envify: 'з Envify',
  file: 'збережено на цьому Mac',
};

/** Що рядок «Пароль і ключі» показує з стану: сервер рахує все тут, клієнт лише малює через `bind`. */
export interface SecretRowState {
  status: UiStatusBadge;
  comment: string;
  tags: UiTag[];
  actions: UiMenuItem[];
  setAt: string | null;
  changedAt: string | null;
}

export interface SecretRowInput {
  configured: boolean;
  source: SecretSource;
  times: SecretTimes;
}

/** Зміна секрета: «Задати» / «Змінити»; Touch ID питає роутер до форми (`auth: 'touchId'`). */
export function secretEditAction(id: string, action: string, form: NonNullable<UiMenuItem['form']>, input: SecretRowInput): UiMenuItem {
  const fromEnv = input.source === 'env' || input.source === 'envify';
  return menuItem(id, input.configured ? 'Змінити' : 'Задати', webUiAction(action, {}), {
    variant: input.configured ? 'default' : 'accent',
    scope: 'mac',
    hint: MAC_ONLY_HINT,
    disabled: fromEnv,
    auth: 'touchId',
    form,
  });
}

/** Рядок «Пароль Web UI»: стан, чіп джерела і пояснення (з часом зміни); правило довжини — в формі. */
export function passwordRowState(input: SecretRowInput): SecretRowState {
  return secretRowState(input, {
    status: input.configured ? { label: 'Задано', tone: 'green' } : { label: 'Не задано', tone: 'red' },
    hint: 'Пароль питають при вході через Tailscale. Значення зберігаються лише на Mac і ніколи не показуються.',
    fromEnvHint: 'Пароль прийшов з конфігу; форма його не перебиває.',
    action: { id: 'webui-password-edit', name: 'setPassword', form: passwordForm() },
  });
}

/** Рядок «Ключ JWT»: стан і пояснення; підписує квитки входу через relay. */
export function jwtRowState(input: SecretRowInput): SecretRowState {
  return secretRowState(input, {
    status: input.configured ? { label: 'Задано', tone: 'green' } : { label: 'Не задано', tone: 'gray' },
    hint: 'Підписує квитки входу у Web UI через relay.',
    fromEnvHint: 'Ключ прийшов з конфігу; форма його не перебиває.',
    action: { id: 'webui-jwt-key-edit', name: 'setJwtKey', form: jwtForm() },
  });
}

function secretRowState(
  input: SecretRowInput,
  spec: { status: UiStatusBadge; hint: string; fromEnvHint: string; action: { id: string; name: string; form: NonNullable<UiMenuItem['form']> } },
): SecretRowState {
  const fromEnv = input.source === 'env' || input.source === 'envify';
  const changed = input.times.changedAt ? `Змінено ${formatWhen(input.times.changedAt)}.` : '';
  const comment = [fromEnv ? `${spec.hint} ${spec.fromEnvHint}` : spec.hint, changed].filter(Boolean).join(' ');
  return {
    status: spec.status,
    comment,
    tags: input.source ? [{ label: SOURCE_LABEL[input.source], tone: 'gray' }] : [],
    actions: [secretEditAction(spec.action.id, spec.action.name, spec.action.form, input)],
    setAt: input.times.setAt,
    changedAt: input.times.changedAt,
  };
}

function passwordForm(): NonNullable<UiMenuItem['form']> {
  return {
    title: 'Пароль Web UI',
    submit: 'Зберегти',
    fields: [
      { name: 'password', label: 'Новий пароль', kind: 'password', required: true, minLength: MIN_PASSWORD_LENGTH, hint: `Щонайменше ${MIN_PASSWORD_LENGTH} символів` },
      { name: 'repeat', label: 'Повторіть пароль', kind: 'password', required: true, sameAs: 'password' },
    ],
  };
}

function jwtForm(): NonNullable<UiMenuItem['form']> {
  return { title: 'Ключ JWT', submit: 'Зберегти', fields: [{ name: 'key', label: 'Новий ключ', kind: 'password', placeholder: 'ключ HS256', required: true }] };
}
