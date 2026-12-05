'use client';
import type { StateFull, UiPageLayout } from '@macontrol/contracts';
import { useMemo, useState } from 'react';
import type { Tagged } from '@/live/pairing/agent-api';
import type { UiSource } from '@/live/sources';
import { useUiLayout } from '@/live/use-ui-layout';
import { isPreviewOn, setPreview } from '@/mocks/preview-flag';
import { PreviewActionHost } from '@/mocks/preview-action-host';
import { withPreview } from '@/mocks/preview-interceptor';
import { useLiveState } from '@/live/use-live-state';
import { AppStateProvider } from '@/sdui/app-state-store';
import { ServerRuntimeProvider } from '@/sdui/runtime';
import { toReadOnlyLayout } from '@/sdui/page-layout';
import { Banner, Shell } from '@/shell/app-shell';
import { Button } from '@/ui/primitives';
import { vercelLogout } from '@/live/web-auth/vercel-login';
import type { ShellResponse } from './layout-response';

const POLL_MS = 5000;

/** Сесія скінчилась (сервер Vercel відповів 401): на вхід, потім назад сюди. */
function toLogin(): void {
  location.replace(`/app/login?next=${encodeURIComponent(location.pathname + location.search + location.hash)}`);
}

/** `fetch` до `/api/ui/*`: 401 — сесії немає, ведемо на вхід. */
async function fetchUi(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (res.status === 401) {
    toLogin();
    throw new Error('401');
  }
  return res;
}

/**
 * Джерело Vercel: індекс з `/api/ui/shell` (разом зі stage, причиною й пульсом агента — їх віддаємо в `onMeta`) і
 * сторінки з `/api/ui/pages/<id>` з ETag. Браузер нічого не підміняє.
 */
function vercelSource(onMeta: (meta: ShellResponse) => void): UiSource {
  return {
    async shell() {
      const res = await fetchUi('/api/ui/shell', { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const meta = (await res.json()) as ShellResponse;
      onMeta(meta);
      return { tag: null, data: meta.shell };
    },
    async page(pageId, tag): Promise<Tagged<UiPageLayout> | null | undefined> {
      const res = await fetchUi(`/api/ui/pages/${encodeURIComponent(pageId)}`, { headers: tag ? { 'If-None-Match': tag } : {} });
      if (res.status === 304) return null;
      if (res.status === 404) return undefined;
      if (!res.ok) throw new Error(String(res.status));
      return { tag: res.headers.get('ETag'), data: toReadOnlyLayout((await res.json()) as UiPageLayout) };
    },
    /**
     * Стейт з `/api/ui/state` (ключ Upstash, scope all) раз на `POLL_MS`: патчів з Vercel немає, тож кожна нова
     * версія приходить як `state.full`. `304` — та сама.
     */
    async live(onMessage, signal) {
      let tag: string | null = null;
      while (!signal.aborted) {
        const res: Response = await fetchUi('/api/ui/state', { signal, headers: tag ? { 'If-None-Match': tag } : {} });
        if (res.ok) {
          tag = res.headers.get('ETag');
          const full = (await res.json()) as StateFull;
          onMessage({ type: 'state.full', ...full });
        } else if (res.status !== 304) {
          throw new Error(String(res.status));
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    },
  };
}

/** Web UI на Vercel: лише перегляд індексу й сторінок з Upstash. Керування — лише у Web UI на Mac. */
export function DemoApp() {
  const [meta, setMeta] = useState<ShellResponse | null>(null);
  // TODO(cleanup): прибрати прев'ю разом з `src/mocks/`, коли нові екрани прийдуть із сервера.
  const [preview] = useState(isPreviewOn);
  const source = useMemo(() => (preview ? withPreview(vercelSource(setMeta)) : vercelSource(setMeta)), [preview]);
  const { shell, pages, error, loaded, send } = useUiLayout(source, POLL_MS);
  const state = useLiveState(source);
  const offline = Boolean(error);

  if (!loaded || (!meta && !shell)) return <div className="s-loading">{offline ? 'Сервер Web UI недоступний' : 'MaControl…'}</div>;
  if (!shell) return <div className="s-loading">{`Інтерфейсу немає${meta?.reason ? ` — Upstash: ${meta.reason}` : ''}`}</div>;
  return (
    <AppStateProvider value={state}>
      {/* Живі сторінки з Upstash уже вимкнені; мок-сторінки прев'ю клікабельні, а їхні дії зупиняє інтерцептор. */}
      <ServerRuntimeProvider mode={preview ? 'live' : 'readonly'} send={preview ? send : undefined}>
        {preview && <PreviewActionHost />}
        <Shell
          shell={shell}
          pages={pages}
          banner={<SourceBanner meta={meta} offline={offline} />}
          sideNote={<LastPing meta={meta} />}
          trailing={
            <>
              <ServerBadge meta={meta} offline={offline} preview={preview} />
              {/* TODO(cleanup): тимчасовий вхід Vercel-збірки, поки немає справжньої авторизації. */}
              <Button size="sm" variant="ghost" onClick={() => {
                  setPreview(false);
                  void vercelLogout().finally(() => location.replace('/app/login'));
                }}>
                Вийти
              </Button>
            </>
          }
        />
      </ServerRuntimeProvider>
    </AppStateProvider>
  );
}

/** Стан сервера в хедері: чи відповідає сайт і чи шле пульс агент на Mac. */
function ServerBadge({ meta, offline, preview }: { meta: ShellResponse | null; offline: boolean; preview: boolean }) {
  const [label, tone] = preview
    ? ["Прев'ю", 'var(--warn)']
    : offline
      ? ['Сайт не відповідає', 'var(--danger)']
      : meta?.agent?.status === 'online'
        ? ['Сервер на Mac онлайн', 'var(--ok)']
        : meta?.agent?.status === 'offline'
          ? ["Сервер на Mac від'єднаний", 'var(--warn)']
          : ['Стан сервера невідомий', 'var(--fg-3)'];
  return (
    <span className="u-badge" style={{ ['--tone' as string]: tone }}>
      {label}
    </span>
  );
}

/**
 * Внизу бічного меню — останній пінг сервера на Mac в Upstash (`ui:alive`), з кожним опитуванням індексу. Прев'ю
 * позначає значок у шапці, тож тут лише пінг (owner, 2026-12-05).
 */
function LastPing({ meta }: { meta: ShellResponse | null }) {
  const at = meta?.agent?.at;
  if (!at) return <>Пінгу від сервера немає</>;
  const time = new Date(at);
  const today = time.toDateString() === new Date().toDateString();
  const label = time.toLocaleString('uk-UA', today ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return <>Останній пінг сервера · {label}</>;
}

/** Банер, коли дані не свіжі: сервер Web UI перестав відповідати або агент не шле пульс. */
function SourceBanner({ meta, offline }: { meta: ShellResponse | null; offline: boolean }) {
  if (offline) return <Banner title="Сервер Web UI не відповідає — показую останнє отримане" details={[]} />;
  if (meta?.agent?.status === 'offline') {
    return <Banner title="Mac офлайн — показую останнє опубліковане" details={['Пульс агента не приходить: сервер зупинено або Mac без мережі.']} />;
  }
  return null;
}
