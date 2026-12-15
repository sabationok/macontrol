'use client';

import { useEffect, useState } from 'react';
import { Panel, Row, Section, Slider } from '@sabationok/umbra-ui';
import { useRuntime } from '@/sdui/runtime';
import { useHasStageConfig } from './web-runtime';
import { GLASS_BLUR_CACHE_KEY, GLASS_BLUR_MAX, GLASS_BLUR_MIN, GLASS_BLUR_STEP, glassFilter, type WebConfig } from './web-config';

/**
 * Ступінь розмиття скла (owner, 2026-12-07). Значення належить stage, а не браузеру: Vercel-сервер тримає його в конфігу
 * вебу свого stage (`/api/web-config`). Тут лише показ і клік; ліба дає токен `--wallpaper-filter`, ми ставимо його на
 * <html>. Локальний Web UI на Mac конфігу stage не має: там розмиття ліби і секції немає.
 */
const ENDPOINT = '/api/web-config';

/** Ставить розмиття на сторінку і запам'ятовує його лише як кеш до наступної відповіді сервера. */
function applyGlassBlur(blur: number) {
  document.documentElement.style.setProperty('--wallpaper-filter', glassFilter(blur));
  try {
    localStorage.setItem(GLASS_BLUR_CACHE_KEY, String(blur));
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
  const hasStageConfig = useHasStageConfig();
  useEffect(() => {
    if (!hasStageConfig) return;
    call('GET').then((config) => applyGlassBlur(config.glassBlur), () => {});
  }, [hasStageConfig]);
  return null;
}

export function GlassBlurSection() {
  const { toast } = useRuntime();
  const [blur, setBlur] = useState<number | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call('GET').then(
      (config) => {
        setBlur(config.glassBlur);
        setSaved(config.glassBlur);
      },
      (e: Error) => setError(e.message),
    );
  }, []);

  // Тягнемо — фон змінюється одразу; відпустили — значення йде в конфіг stage.
  const preview = (next: number) => {
    setBlur(next);
    applyGlassBlur(next);
  };

  const commit = (next: number) => {
    call('PUT', { glassBlur: next }).then(
      (config) => {
        setBlur(config.glassBlur);
        setSaved(config.glassBlur);
      },
      (e: Error) => {
        if (saved !== null) preview(saved);
        toast('error', 'Розмиття не змінено', e.message);
      },
    );
  };

  return (
    <Section title="Скло" error={error}>
      <Panel>
        <Row
          label="Розмиття фону"
          hint={blur === null ? 'Для цього stage, у всіх браузерах' : `${blur} px · для цього stage, у всіх браузерах`}
          value={
            blur === null ? null : (
              <Slider
                label="Розмиття фону"
                value={blur}
                min={GLASS_BLUR_MIN}
                max={GLASS_BLUR_MAX}
                step={GLASS_BLUR_STEP}
                onChange={preview}
                onCommit={commit}
              />
            )
          }
        />
      </Panel>
    </Section>
  );
}

export function GlassBlurSectionIfStage() {
  return useHasStageConfig() ? <GlassBlurSection /> : null;
}
