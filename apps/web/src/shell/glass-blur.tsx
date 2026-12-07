'use client';

import { useEffect, useState } from 'react';
import { Panel, Row, Section, Segmented } from '@sabationok/umbra-ui';
import { useRuntime } from '@/sdui/runtime';
import {
  GLASS_BLURS,
  GLASS_BLUR_CACHE_KEY,
  GLASS_BLUR_LABELS,
  glassFilter,
  isGlassBlur,
  type GlassBlur,
  type WebConfig,
} from './web-config';

/**
 * Ступінь розмиття скла (owner, 2026-12-07). Значення належить stage, а не браузеру: Vercel-сервер тримає його в конфігу
 * вебу свого stage (`/api/web-config`). Тут лише показ і клік; ліба дає токен `--wallpaper-filter`, ми ставимо його на
 * <html>. Локальний Web UI на Mac конфігу stage не має: там розмиття ліби і секції немає.
 */
const ENDPOINT = '/api/web-config';
const HAS_STAGE_CONFIG = process.env.NEXT_PUBLIC_BUILD_TARGET !== 'local';
const OPTIONS = GLASS_BLURS.map((value) => ({ value, label: GLASS_BLUR_LABELS[value] }));

/** Ставить розмиття на сторінку і запам'ятовує його лише як кеш до наступної відповіді сервера. */
function applyGlassBlur(blur: GlassBlur) {
  document.documentElement.style.setProperty('--wallpaper-filter', glassFilter(blur));
  try {
    localStorage.setItem(GLASS_BLUR_CACHE_KEY, blur);
  } catch {}
}

async function call(method: 'GET' | 'PUT', body?: Partial<WebConfig>): Promise<WebConfig> {
  const response = await fetch(ENDPOINT, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message ?? `Помилка ${response.status}`);
  return data as WebConfig;
}

/** Один раз на старті: бере значення stage з сервера і ставить його. */
export function GlassBlurBoot() {
  useEffect(() => {
    if (!HAS_STAGE_CONFIG) return;
    call('GET').then((config) => applyGlassBlur(config.glassBlur), () => {});
  }, []);
  return null;
}

export function GlassBlurSection() {
  const { toast } = useRuntime();
  const [blur, setBlur] = useState<GlassBlur | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call('GET').then((config) => setBlur(config.glassBlur), (e: Error) => setError(e.message));
  }, []);

  const change = (next: string) => {
    if (!isGlassBlur(next)) return;
    const previous = blur;
    setBlur(next);
    applyGlassBlur(next);
    call('PUT', { glassBlur: next }).then(
      (config) => setBlur(config.glassBlur),
      (e: Error) => {
        if (previous) {
          setBlur(previous);
          applyGlassBlur(previous);
        }
        toast('error', 'Розмиття не змінено', e.message);
      },
    );
  };

  return (
    <Section title="Скло" error={error}>
      <Panel>
        <Row
          label="Розмиття фону"
          hint="Для цього stage, у всіх браузерах"
          value={blur ? <Segmented value={blur} options={OPTIONS} onChange={change} /> : null}
        />
      </Panel>
    </Section>
  );
}

export function GlassBlurSectionIfStage() {
  return HAS_STAGE_CONFIG ? <GlassBlurSection /> : null;
}
