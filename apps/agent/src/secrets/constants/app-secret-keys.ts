/** Глобальні секрети аппки: перше ім'я — основне, решта — старі імена, які ще читаємо. */
export const APP_SECRET_KEYS = {
  /** Ключ воркспейсу webhooxy: ним агент підписує `proxy_auth` і `auth.token` WS. Один на аппку. */
  workspaceToken: ['WEBHOOXY_WORKSPACE_TOKEN'],
  /** Ключ JWT аппки (HS256): квитки viewer-ів relay тощо. Спільний з Web UI. */
  jwtKey: ['MACONTROL_JWT_KEY', 'WEBHOOXY_JWT_TICKET_KEY'],
  /** Пароль входу у Web UI (через Tailscale), мінімальна довжина залежить від рівня безпеки (`security.level`, типовий за stage). Перевіряє лише агент. */
  dashboardPassword: ['MACONTROL_DASHBOARD_PASSWORD'],
  // TODO(cleanup): агент публікує для Vercel через сховище сайту (web-store); прямий Upstash більше не читається.
  // Прибрати разом із формою «Remote KV Store» після рішення власника.
  /** Remote KV Store (Upstash REST): колись сервер клав сюди стан для Web UI на Vercel. Задається формою на «Мережах». */
  upstashUrl: ['UPSTASH_REDIS_REST_URL'],
  upstashToken: ['UPSTASH_REDIS_REST_TOKEN'],
  /** Пароль префікса сервера у сховищі Web UI на Vercel. Сервер генерує його сам; власник може змінити на Mac. */
  webStorePassword: ['MACONTROL_WEB_STORE_PASSWORD'],
  /** Токен доступу до того префікса, виданий сайтом за паролем. Сервер отримує й оновлює його сам. */
  webStoreToken: ['MACONTROL_WEB_STORE_TOKEN'],
  /** Ключ резерву сайту (`STORE_RESERVE_KEY` на Vercel): лише з ним сайт дає створити префікс stage. Задає власник. */
  webStoreReserveKey: ['MACONTROL_WEB_STORE_RESERVE_KEY'],
} as const;

export type AppSecretField = keyof typeof APP_SECRET_KEYS;
