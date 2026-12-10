'use client';
import type { StateFull, UiPageLayout } from '@macontrol/contracts';
import { Activity } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Tagged } from '@/live/pairing/agent-api';
import { localSource, type UiSource } from '@/live/sources';
import { useUiLayout } from '@/live/use-ui-layout';
import { interceptorNotice, withPreview } from '@/mocks/preview-interceptor';
import { isPreviewStage } from '@/mocks/preview-stage';
import { useLiveState } from '@/live/use-live-state';
import { AppStateProvider } from '@/sdui/app-state-store';
import { ServerRuntimeProvider } from '@/sdui/runtime';
import { toReadOnlyLayout } from '@/sdui/page-layout';
import { Banner, Shell } from '@/shell/app-shell';
import { Button } from '@sabationok/umbra-ui';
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
 * сторінки з `/api/ui/pages/<id>` з ETag, лише для перегляду. Браузер нічого не підміняє.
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
      const layout = (await res.json()) as UiPageLayout;
      return { tag: res.headers.get('ETag'), data: toReadOnlyLayout(layout) };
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

/**
 * Stage preview (owner, 2026-12-05/06): свого сервера немає. Індекс, сторінки й стейт — застиглий знімок dev з
 * `/api/ui/*` (сервер Vercel копіює його зі сховища з TTL), мок-модулі інтерцептора зверху, статистика моків — мок-API
 * (`/api/mock/stats/<name>`). Знімка немає чи запит упав — те саме, що без сервера: порожній індекс і лише моки.
 */
function snapshotSource(): UiSource {
  return {
    async shell() {
      try {
        const res = await fetch('/api/ui/shell', { cache: 'no-store' });
        const meta = res.ok ? ((await res.json()) as ShellResponse) : null;
        return { tag: 'snapshot', data: meta?.shell ?? null };
      } catch {
        return { tag: 'none', data: null };
      }
    },
    async page(pageId, tag): Promise<Tagged<UiPageLayout> | null | undefined> {
      try {
        const res = await fetch(`/api/ui/pages/${encodeURIComponent(pageId)}`, { headers: tag ? { 'If-None-Match': tag } : {} });
        if (res.status === 304) return null;
        if (!res.ok) return undefined;
        return { tag: res.headers.get('ETag'), data: (await res.json()) as UiPageLayout };
      } catch {
        return undefined;
      }
    },
    /** Знімок стейту один раз: він застиглий, опитувати нічого. */
    async live(onMessage) {
      const res = await fetch('/api/ui/state').catch(() => null);
      if (res?.ok) onMessage({ type: 'state.full', ...((await res.json()) as StateFull) });
    },
  };
}

async function fetchMockStat(name: string): Promise<unknown> {
  const res = await fetch(`/api/mock/stats/${encodeURIComponent(name)}`, { cache: 'no-store' });
  return res.ok ? ((await res.json()) as unknown) : undefined;
}

/** Web UI на Vercel: на stage preview — знімок dev і моки, на dev і production — перегляд опублікованого сервером. */
export function DemoApp() {
  return isPreviewStage() ? <PreviewApp /> : <LiveApp />;
}

/** Проксі сервера Next до сервера прев'ю (`app/api/server`): токен додає Next, браузер його не бачить. */
const PREVIEW_SERVER_BASE = '/api/server';

/** Чи є сервер прев'ю: проксі відповів індексом. Немає (404) чи недоступний (502) — прев'ю на знімку dev. */
async function hasPreviewServer(): Promise<boolean> {
  const res = await fetch(`${PREVIEW_SERVER_BASE}/api/ui/shell`, { cache: 'no-store' }).catch(() => null);
  return !!res?.ok;
}

/** Stage preview: зі своїм сервером (мок-воркер, `pnpm server:preview`), якщо він є, інакше на знімку dev. */
function PreviewApp() {
  const [server, setServer] = useState<boolean | null>(null);
  useEffect(() => {
    void hasPreviewServer().then(setServer);
  }, []);
  if (server === null) return <div className="s-loading">MaControl…</div>;
  return <PreviewView server={server} />;
}

function PreviewView({ server }: { server: boolean }) {
  const source = useMemo(() => withPreview(server ? localSource(null, PREVIEW_SERVER_BASE) : snapshotSource(), fetchMockStat), [server]);
  const { shell, pages, loaded, send } = useUiLayout(source, POLL_MS);
  const state = useLiveState(source);
  if (!loaded || !shell) return <div className="s-loading">MaControl…</div>;
  return (
    <AppStateProvider value={state}>
      {/* Події приймає інтерцептор: моки — собі, решта — серверу прев'ю; без нього прості налаштування — у стейт. */}
      <ServerRuntimeProvider mode="live" send={send} notifyError={interceptorNotice}>
        <Shell
          shell={shell}
          pages={pages}
          sideNote={<PreviewNote server={server} />}
        />
      </ServerRuntimeProvider>
    </AppStateProvider>
  );
}

function LiveApp() {
  const [meta, setMeta] = useState<ShellResponse | null>(null);
  const source = useMemo(() => vercelSource(setMeta), []);
  const { shell, pages, error, loaded } = useUiLayout(source, POLL_MS);
  const state = useLiveState(source);
  const offline = Boolean(error);

  if (!loaded || (!meta && !shell)) return <div className="s-loading">{offline ? 'Сервер Web UI недоступний' : 'MaControl…'}</div>;
  if (!shell) return <div className="s-loading">{`Інтерфейсу немає${meta?.reason ? ` — Upstash: ${meta.reason}` : ''}`}</div>;
  return (
    <AppStateProvider value={state}>
      <ServerRuntimeProvider mode="readonly">
        <Shell
          shell={shell}
          pages={pages}
          banner={<SourceBanner meta={meta} offline={offline} />}
          sideNote={<ServerNote meta={meta} offline={offline} />}
          trailing={
            <>
              <ServerBadge meta={meta} offline={offline} />
              {/* TODO(cleanup): тимчасовий вхід Vercel-збірки, поки немає справжньої авторизації. */}
              <Button size="sm" variant="ghost" onClick={() => void vercelLogout().finally(() => location.replace('/app/login'))}>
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
function ServerBadge({ meta, offline }: { meta: ShellResponse | null; offline: boolean }) {
  const [label, tone] = offline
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

/** Пінг вважається свіжим, поки не минуло два інтервали пульсу; інтервал невідомий — хвилина. */
const PING_FALLBACK_S = 60;

type ServerTone = 'ok' | 'warn' | 'danger' | 'off';

/**
 * Плашка стану сервера внизу сайдбару, як «Сервер активний» у Mac-аппці: пульс `ui:alive` з Upstash.
 * Перезапуску й інших дій над сервером у вебі немає — лише стан.
 */
function ServerNote({ meta, offline }: { meta: ShellResponse | null; offline: boolean }) {
  // Тік лише для показу «скільки минуло»; дані приходять з опитуванням індексу.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const agent = meta?.agent;
  const age = agent?.at ? Math.max(0, Math.round((now - Date.parse(agent.at)) / 1000)) : null;
  const fresh = age !== null && age <= 2 * (agent?.every ?? PING_FALLBACK_S);
  const [title, tone, detail]: [string, ServerTone, string] = offline
    ? ['Сайт не відповідає', 'danger', 'Показано останнє отримане']
    : agent?.status === 'unknown'
      ? ['Стан сервера невідомий', 'off', 'Пульс вимкнено на Mac']
      : agent?.status === 'online' && fresh
        ? ['Сервер активний', 'ok', `Пінг · ${formatAge(age ?? 0)} тому`]
        : ["Сервер від'єднаний", 'warn', age === null ? 'Пінгу від сервера немає' : `Пінг · ${formatAge(age)} тому`];
  return (
    <div className="s-server" data-tone={tone}>
      <Activity />
      <span>
        {title}
        <br />
        <small>{detail}</small>
        <br />
        <small>Перегляд · керування лише у Web UI на Mac</small>
      </span>
    </div>
  );
}

function formatAge(s: number): string {
  if (s < 60) return `${s} с`;
  if (s < 3600) return `${Math.floor(s / 60)} хв`;
  if (s < 86400) return `${Math.floor(s / 3600)} год`;
  return `${Math.floor(s / 86400)} дн`;
}

/** Плашка внизу сайдбару на stage preview: сервера тут немає за задумом, а не через збій. */
function PreviewNote({ server }: { server: boolean }) {
  return (
    <div className="s-server" data-tone={server ? 'ok' : 'off'}>
      <Activity />
      <span>
        {server ? "Сервер прев'ю" : 'Сервера немає'}
        <br />
        <small>Stage preview · тестові дані</small>
      </span>
    </div>
  );
}

/** Банер, коли дані не свіжі: сервер Web UI перестав відповідати або агент не шле пульс. */
function SourceBanner({ meta, offline }: { meta: ShellResponse | null; offline: boolean }) {
  if (offline) return <Banner title="Сервер Web UI не відповідає — показую останнє отримане" details={[]} />;
  if (meta?.agent?.status === 'offline') {
    return <Banner title="Mac офлайн — показую останнє опубліковане" details={['Пульс агента не приходить: сервер зупинено або Mac без мережі.']} />;
  }
  return null;
}
