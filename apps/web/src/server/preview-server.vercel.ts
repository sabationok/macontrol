import 'server-only';
import { readStage } from './stage-config.vercel';

/** Сервер stage preview, до якого ходить сервер Next (owner, 2026-12-09): адреса і головний токен. */
export interface PreviewServer {
  url: string;
  token: string;
}

/**
 * Сервер прев'ю з env (`PREVIEW_SERVER_URL`, `PREVIEW_SERVER_TOKEN`), лише на stage preview. Немає — прев'ю працює
 * без сервера, як раніше (знімок dev і моки). Токен живе лише тут: браузер ходить у `/api/server/*`, ключ додає Next.
 */
export function previewServer(env: NodeJS.ProcessEnv = process.env): PreviewServer | null {
  if (readStage(env) !== 'preview') return null;
  const url = env.PREVIEW_SERVER_URL?.replace(/\/+$/, '');
  const token = env.PREVIEW_SERVER_TOKEN;
  return url && token ? { url, token } : null;
}
