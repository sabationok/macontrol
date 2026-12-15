import { sessionRoute, previewOnly, HttpException } from '@/server/api';
import { NextResponse } from 'next/server';
import { readMockStat } from '@/server/mock/mock-stats.vercel';

export const dynamic = 'force-dynamic';

/** Мок-статистика stage preview: є лише там; на dev і production цього роуту немає (404). */
export const GET = sessionRoute<{ name: string }>().guard(previewOnly).handle(async ({ params }) => {
  const { name } = params;
  const stat = await readMockStat(name);
  if (!stat) throw new HttpException(404, 'UNKNOWN_STAT', `Мок-статистики «${name}» немає`);
  return NextResponse.json(stat.value, { headers: { 'Cache-Control': 'no-store', 'X-Mock-Source': stat.source } });
});
