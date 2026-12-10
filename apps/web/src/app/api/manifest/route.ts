import type { NextRequest } from 'next/server';
import devBuild from '@/generated/dev-build.json';
import { buildManifest } from '@/server/portal/manifest.vercel';
import { readStage } from '@/server/stage-config.vercel';
import { sha256 } from '@/server/store/store-crypto';
import { storeService } from '@/server/store/store-service.vercel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: NextRequest): Response {
  const hostname = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = hostname ? `https://${hostname}` : request.nextUrl.origin;
  const json = JSON.stringify(buildManifest(readStage(), url, devBuild.version, storeService.isConfigured()));
  const etag = `"${sha256(json).slice(0, 16)}"`;
  const headers = { 'Cache-Control': 'public, max-age=60', ETag: etag };
  const matches = request.headers.get('if-none-match')?.split(',').some((tag) => {
    const value = tag.trim();
    return value === '*' || value === etag || value === `W/${etag}`;
  });
  if (matches) return new Response(null, { status: 304, headers });
  return new Response(json, { headers: { ...headers, 'Content-Type': 'application/json' } });
}
