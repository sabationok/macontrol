import { sessionRoute } from '@/server/api';
import { STORE_UI_KEYS, type UiShell } from '@macontrol/contracts';
import { NextResponse } from 'next/server';
import type { ShellResponse } from '@/demo/layout-response';
import { readStage, readUi } from '@/server/stage-config.vercel';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * Індекс роутів з префікса свого stage у сховищі (`ui:shell`). Пульсу агента немає: сервер сховище не пінгує
 * (spec `state-shape-spec.md` 4б.8). TODO(4б.7): віддавати час останнього запису, щоб показувати офлайн.
 * Немає префікса чи ключа — `shell: null` з причиною.
 */
export const GET = sessionRoute().handle(async () => {
  const stage = readStage();
  const body = await readShell(stage).catch((error: Error) => ({ shell: null, stage, reason: error.message }));
  return NextResponse.json(body, { headers: NO_STORE });
});

async function readShell(stage: ReturnType<typeof readStage>): Promise<ShellResponse> {
  const read = await readUi([STORE_UI_KEYS.shell]);
  if (!read.values) return { shell: null, stage, reason: read.reason };
  const [shell] = read.values;
  if (!shell) return { shell: null, stage, reason: 'агент ще не опублікував інтерфейс' };
  return { shell: JSON.parse(shell) as UiShell, stage, reason: null };
}
