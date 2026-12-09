import 'server-only';
import { STORE_STAGE_PREFIX, type StoreStage } from '@macontrol/contracts';
import { StoreUnavailableError } from './store/store-redis.vercel';
import { storeService, StoreHttpError } from './store/store-service.vercel';
import { readDevSnapshot, SNAPSHOT_PREFIX } from './mock/dev-snapshot.vercel';

/**
 * Stage цього деплою Web UI з env (`STAGE`), не з NODE_ENV: `production` і `preview` лише явно, інакше `dev`.
 * dev і production читають інтерфейс зі сховища, з префікса сервера MaControl свого stage (`STORE_STAGE_PREFIX`).
 * `preview` (owner, 2026-12-05) — stage без сервера: моки (`src/mocks`, `/api/mock`) поверх застиглого знімка dev
 * (owner, 2026-12-06; `mock/dev-snapshot.vercel.ts`). Знімка немає — лише моки. Є сервер прев'ю
 * (`PREVIEW_SERVER_URL`, `preview-server.vercel.ts`) — Web UI ходить у нього через `/api/server/*` (owner, 2026-12-09).
 */
export type Stage = StoreStage | 'preview';

export function readStage(env: NodeJS.ProcessEnv = process.env): Stage {
  return env.STAGE === 'production' || env.STAGE === 'preview' ? env.STAGE : 'dev';
}

export type UiRead = { values: (string | null)[]; prefix: string; reason: null } | { values: null; prefix: string; reason: string };

/** Ключі UI з префікса свого stage. Сховища чи префікса немає — причина замість значень; вигаданого нічого. */
export async function readUi(keys: string[]): Promise<UiRead> {
  const stage = readStage();
  const prefix = stage === 'preview' ? SNAPSHOT_PREFIX : STORE_STAGE_PREFIX[stage];
  try {
    if (stage === 'preview') return { values: await readDevSnapshot(keys), prefix, reason: null };
    const values = await storeService.readOwn(prefix, keys);
    if (!values) return { values: null, prefix, reason: `префікса «${prefix}» у сховищі ще немає: агент цього stage ще не підключився` };
    return { values, prefix, reason: null };
  } catch (error) {
    if (error instanceof StoreHttpError || error instanceof StoreUnavailableError) return { values: null, prefix, reason: error.message };
    throw error;
  }
}
