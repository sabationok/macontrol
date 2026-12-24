import 'server-only';
import { REDIS_KEY_PREFIX } from '@macontrol/contracts';
import { DEFAULT_WEB_CONFIG, isGlassBlur, type WebConfig, type WebConfigPatch } from '@/shell/web-config';
import { getStoreClient } from './store/store-provider.vercel';
import { readStage } from './stage-config.vercel';

/**
 * Конфіг Web UI свого stage (owner, 2026-12-07: «зберігай у конфігах вебу на тому стейджі, який відкривається»).
 * Один ключ на stage, `macontrol:web:<stage>:config`: dev, preview і production не бачать конфігів одне одного,
 * а сервер MaControl про цей ключ не знає.
 */
const configKey = () => `${REDIS_KEY_PREFIX}web:${readStage()}:config`;

export async function readWebConfig(): Promise<WebConfig> {
  const raw = await getStoreClient().command<string | null>(['GET', configKey()]);
  const parsed = raw ? (JSON.parse(raw) as Partial<WebConfig>) : {};
  return { glassBlur: isGlassBlur(parsed.glassBlur) ? parsed.glassBlur : DEFAULT_WEB_CONFIG.glassBlur };
}

export async function updateWebConfig(patch: WebConfigPatch): Promise<WebConfig> {
  const next = { ...(await readWebConfig()), ...patch };
  await getStoreClient().command(['SET', configKey(), JSON.stringify(next)]);
  return next;
}
