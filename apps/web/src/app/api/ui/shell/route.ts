import { STORE_UI_KEYS, type UiAlive, type UiShell } from '@macontrol/contracts';
import { NextResponse } from 'next/server';
import type { ShellResponse } from '@/demo/layout-response';
import { readStage, readUi } from '@/server/stage-config.vercel';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** Пульс агента: окремий ключ зі своїм коротким TTL. Немає — агент офлайн; `every: null` — пульс вимкнено. */
function agentPulse(raw: string | null): NonNullable<ShellResponse['agent']> {
  if (!raw) return { status: 'offline', at: null, every: null };
  const alive = JSON.parse(raw) as UiAlive;
  return { status: alive.every === null ? 'unknown' : 'online', at: alive.at, every: alive.every };
}

/**
 * Індекс роутів і пульс агента з префікса свого stage у сховищі (`ui:shell`, `ui:alive`), одним запитом. Без ETag:
 * пульс міняється щоразу, а індекс малий. Немає префікса чи ключа — `shell: null` з причиною.
 */
export async function GET(): Promise<NextResponse<ShellResponse>> {
  const stage = readStage();
  try {
    const read = await readUi([STORE_UI_KEYS.shell, STORE_UI_KEYS.alive]);
    if (!read.values) return NextResponse.json({ shell: null, stage, reason: read.reason }, { headers: NO_STORE });
    const [shell, alive] = read.values;
    if (!shell) return NextResponse.json({ shell: null, stage, reason: 'агент ще не опублікував інтерфейс' }, { headers: NO_STORE });
    return NextResponse.json({ shell: JSON.parse(shell) as UiShell, stage, reason: null, agent: agentPulse(alive) }, { headers: NO_STORE });
  } catch (error) {
    return NextResponse.json({ shell: null, stage, reason: (error as Error).message }, { headers: NO_STORE });
  }
}
