import { NextResponse } from 'next/server';
import { readMockStat } from '@/server/mock/mock-stats.vercel';
import { readStage } from '@/server/stage-config.vercel';

export const dynamic = 'force-dynamic';

/** Мок-статистика stage preview: є лише там; на dev і production цього роуту немає (404). */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  if (readStage() !== 'preview') return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404 });
  const { name } = await params;
  const stat = await readMockStat(name);
  if (!stat) return NextResponse.json({ code: 'UNKNOWN_STAT', message: `Мок-статистики «${name}» немає` }, { status: 404 });
  return NextResponse.json(stat.value, { headers: { 'Cache-Control': 'no-store', 'X-Mock-Source': stat.source } });
}
