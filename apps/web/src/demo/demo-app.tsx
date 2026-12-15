'use client';
import { UI_PULSE_TIMEOUT_MS, type StateFull, type UiPageLayout, type UiStoreEvent } from '@macontrol/contracts';
import { Activity } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Tagged } from '@/live/pairing/agent-api';
import { holdUntilAbort, localSource, type UiSource } from '@/live/sources';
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
function vercelSource(onMeta: (meta: ShellResponse) => void, unavailable: (value: boolean) => void): UiSource {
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
    async live(onMessage, signal) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let events: EventSource | undefined;
      function pulse(at: string | null) {
        clearTimeout(timer);
        const remaining = at ? UI_PULSE_TIMEOUT_MS - Math.max(0, Date.now() - Date.parse(at)) : 0;
        unavailable(!(remaining > 0));
        if (remaining > 0) timer = setTimeout(() => unavailable(true), remaining);
      }
      async function snapshot(initial = false) {
        const res = await fetchUi('/api/ui/state', { signal, cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        const { pulseAt, ...full } = await res.json() as StateFull & { pulseAt: string | null };
        if (signal.aborted) return;
        if (initial) pulse(pulseAt);
        onMessage({ type: 'state.full', ...full });
      }
      try {
        await snapshot(true);
        if (signal.aborted) return;
        events = new EventSource('/api/ui/events');
        events.onerror = () => events?.close();
        let pending = Promise.resolve();
        events.onmessage = ({ data }) => {
          if (signal.aborted) return;
          const event = JSON.parse(data) as UiStoreEvent;
          switch (event.type) {
            case 'pulse':
              pulse(event.at);
              break;
            case 'layout.changed':
              onMessage({ type: 'layout.updated', updated: { pageId: '', auto: true, rev: event.rev } });
              break;
            case 'state.patch': {
              // Serialize state recovery only. Pulses must not wait for a slow snapshot.
              const { from, rev, ops } = event;
              pending = pending.then(async () => {
                if (!signal.aborted && !onMessage({ type: 'state.patch', rev, ops }, from)) await snapshot();
              }).catch(() => { /* The next gap requests a fresh snapshot. */ });
              break;
            }
          }
        };
      } catch {
        if (!signal.aborted) unavailable(true);
      }
      await holdUntilAbort(signal);
      events?.close();
      clearTimeout(timer);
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
    async live(onMessage, signal) {
      const res = await fetch('/api/ui/state', { signal }).catch(() => null);
      if (res?.ok) onMessage({ type: 'state.full', ...((await res.json()) as StateFull) });
      await holdUntilAbort(signal);
    },
  };
}

async function fetchMockStat(name: string): Promise<unknown> {
  const res = await fetch(`/api/mock/stats/${encodeURIComponent(name)}`, { cache: 'no-store' });
  return res.ok ? ((await res.json()) as unknown) : undefined;
}

export function DemoApp() {
  return isPreviewStage() ? <StageApp /> : <LiveApp />;
}

/** Проксі сервера Next до сервера прев'ю (`app/api/server`): ключ додає Next, браузер його не бачить. */
const PREVIEW_SERVER_BASE = '/api/server';

/** Чи є сервер прев'ю: проксі відповів індексом. Немає (404) чи недоступний (502) — прев'ю на знімку dev. */
async function hasPreviewServer(): Promise<boolean> {
  const res = await fetch(`${PREVIEW_SERVER_BASE}/api/ui/shell`, { cache: 'no-store' }).catch(() => null);
  return !!res?.ok;
}

/** Stage preview: зі своїм сервером (мок-воркер, `pnpm server:preview`), якщо він є, інакше на знімку dev. */
function StageApp() {
  const [server, setServer] = useState<boolean | null>(null);
  useEffect(() => {
    void hasPreviewServer().then(setServer);
  }, []);
  if (server === null) return <div className="s-loading">MaControl…</div>;
  return <StageView server={server} />;
}

function StageView({ server }: { server: boolean }) {
  const source = useMemo(() => withPreview(server ? localSource(PREVIEW_SERVER_BASE) : snapshotSource(), fetchMockStat), [server]);
  const state = useLiveState(source);
  const { shell, pages, error, loaded, send, reload } = useUiLayout(source, state);
  if (loaded && !shell && error) {
    return (
      <div className="s-loading">
        {`Сервер недоступний: ${error}`}
        <Button size="sm" variant="ghost" onClick={() => void reload()}>Оновити</Button>
      </div>
    );
  }
  if (!loaded || !shell) return <div className="s-loading">MaControl…</div>;
  return (
    <AppStateProvider value={state}>
      <ServerRuntimeProvider mode="live" send={send} notifyError={interceptorNotice}>
        <Shell shell={shell} pages={pages} sideNote={<StageNote />} />
      </ServerRuntimeProvider>
    </AppStateProvider>
  );
}

function LiveApp() {
  const [meta, setMeta] = useState<ShellResponse | null>(null);
  // «Оновити» створює джерело наново: індекс, сторінка на екрані і стейт читаються ще раз; таймера немає.
  const [epoch, setEpoch] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const source = useMemo(() => vercelSource(setMeta, setUnavailable), [epoch]);
  const state = useLiveState(source);
  const { shell, pages, error, loaded } = useUiLayout(source, state);
  const offline = Boolean(error);

  if (!loaded || (!meta && !shell)) return <div className="s-loading">{offline ? 'Сервер Web UI недоступний' : 'MaControl…'}</div>;
  if (!shell) return <div className="s-loading">{`Інтерфейсу немає${meta?.reason ? ` — сховище: ${meta.reason}` : ''}`}</div>;
  return (
    <AppStateProvider value={state}>
      <ServerRuntimeProvider mode="readonly">
        <Shell
          shell={shell}
          pages={pages}
          banner={<SourceBanner offline={offline} unavailable={unavailable} />}
          sideNote={<ServerNote offline={offline} />}
          trailing={
            <>
              <ServerBadge offline={offline} />
              <Button size="sm" variant="ghost" onClick={() => setEpoch((n) => n + 1)}>
                Оновити
              </Button>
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

function ServerBadge({ offline }: { offline: boolean }) {
  if (!offline) return null;
  return (
    <span className="u-badge" style={{ ['--tone' as string]: 'var(--danger)' }}>
      Сайт не відповідає
    </span>
  );
}

/** Плашка стану внизу сайдбару: чи відповідає сайт; перегляд без керування. */
function ServerNote({ offline }: { offline: boolean }) {
  const tone = offline ? 'danger' : 'off';
  return (
    <div className="s-server" data-tone={tone}>
      <Activity />
      <span>
        {offline ? 'Сайт не відповідає' : 'Перегляд'}
        <br />
        <small>{offline ? 'Показано останнє отримане' : 'Керування лише у Web UI на Mac'}</small>
      </span>
    </div>
  );
}

function StageNote() {
  return (
    <div className="s-server" data-tone="off">
      <Activity />
      <span>
        Сервера немає
        <br />
        <small>Stage preview · тестові дані</small>
      </span>
    </div>
  );
}

/** Банер, коли дані не свіжі: сервер Web UI перестав відповідати. */
function SourceBanner({ offline, unavailable }: { offline: boolean; unavailable: boolean }) {
  if (unavailable) return <Banner title="Сервер недоступний" details={[]} />;
  if (offline) return <Banner title="Сервер Web UI не відповідає — показую останнє отримане" details={[]} />;
  return null;
}
