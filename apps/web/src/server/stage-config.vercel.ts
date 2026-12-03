import 'server-only';
import { STORE_STAGE_PREFIX, type StoreStage } from '@macontrol/contracts';
import { StoreUnavailableError } from './store/store-redis.vercel';
import { storeService, StoreHttpError } from './store/store-service.vercel';

/**
 * Stage цього деплою Web UI з env (`STAGE`), не з NODE_ENV: `dev`, `production` або `preview` (окремий деплой для
 * перевірки нового вебу). Інтерфейс сайт читає лише зі сховища, з префікса свого stage (`STORE_STAGE_PREFIX`):
 * preview → `macontrol-preview`, dev → `macontrol-dev`. Без STAGE — preview: чужі дані dev не підхоплюються.
 */
export type Stage = StoreStage;

export function readStage(env: NodeJS.ProcessEnv = process.env): Stage {
  return env.STAGE === 'dev' || env.STAGE === 'production' ? env.STAGE : 'preview';
}

export type UiRead = { values: (string | null)[]; prefix: string; reason: null } | { values: null; prefix: string; reason: string };

/** Ключі UI з префікса свого stage. Сховища чи префікса немає — причина замість значень; вигаданого нічого. */
export async function readUi(keys: string[]): Promise<UiRead> {
  const prefix = STORE_STAGE_PREFIX[readStage()];
  try {
    const values = await storeService.readOwn(prefix, keys);
    if (!values) return { values: null, prefix, reason: `префікса «${prefix}» у сховищі ще немає: агент цього stage ще не підключився` };
    return { values, prefix, reason: null };
  } catch (error) {
    if (error instanceof StoreHttpError || error instanceof StoreUnavailableError) return { values: null, prefix, reason: error.message };
    throw error;
  }
}
