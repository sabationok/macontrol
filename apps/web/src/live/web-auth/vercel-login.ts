// TODO(cleanup): тимчасовий вхід Vercel-збірки, поки в неї немає ключа до Envify і справжньої авторизації (Nest auth).
import type { AgentError } from '@/live/pairing/agent-api';
import type { LoginTarget } from './login-form-page';

async function post(path: string, body: unknown): Promise<void> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (res.ok) return;
  const data = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
  throw Object.assign(new Error(data.message ?? `HTTP ${res.status}`), { code: data.code, status: res.status }) as AgentError;
}

/** Вхід Vercel-збірки: пароль перевіряє її сервер (`/api/auth/login`), сесія — кука на 12 год. */
export const VERCEL_LOGIN: LoginTarget = {
  login: ({ password }) => post('/api/auth/login', { password }),
  idle: false,
  home: '/',
  footer: 'Той самий пароль дашборду, що в Envify. Вхід діє 12 годин.',
  errors: { PASSWORD_NOT_SET: 'Пароль ще не задано: потрібен DASHBOARD_PASSWORD у налаштуваннях проєкту на Vercel.' },
  // Кука `mc_preview` уже стоїть (перемикач), middleware пустить читання без сесії.
  openPreview: (next) => location.replace(next),
};

export const vercelLogout = () => post('/api/auth/logout', {});
