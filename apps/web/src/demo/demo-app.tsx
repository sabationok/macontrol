'use client';
import type { StateFull, UiPageLayout } from '@macontrol/contracts';
import { Activity } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Tagged } from '@/live/pairing/agent-api';
import type { UiSource } from '@/live/sources';
import { useUiLayout } from '@/live/use-ui-layout';
import { isPreviewAvailable, isPreviewOn, setPreview } from '@/mocks/preview-flag';
import { interceptorNotice, withPreview } from '@/mocks/preview-interceptor';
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
 * сторінки з `/api/ui/pages/<id>` з ETag. Браузер нічого не підміняє. `readOnly` — сторінки лише для перегляду;
 * у прев'ю їх контроли лишаються живими, бо події приймає інтерцептор.
 */
function vercelSource(onMeta: (meta: ShellResponse) => void, readOnly: boolean): UiSource {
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
      return { tag: res.headers.get('ETag'), data: readOnly ? toReadOnlyLayout(layout) : layout };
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

/** Сервера stage немає: пульс не приходить або він ще нічого не опублікував. */
function serverMissing(meta: ShellResponse | null): boolean {
  return meta !== null && (meta.shell === null || meta.agent?.status === 'offline');
}

/**
 * Web UI на Vercel: перегляд індексу й сторінок з Upstash; керування — лише у Web UI на Mac. Прев'ю — кнопкою або
 * само, коли сервера stage немає (owner, 2026-12-05): тоді інтерцептор приймає всі роути, прості налаштування
 * лягають у стейт клієнта, решта дій — «не підтримується в прев'ю». На Mac нічого не йде.
 * Зміна режиму перемонтовує екран (`key`): кеш сторінок і стейт прев'ю не змішуються з живими.
 */
export function DemoApp() {
  const [meta, setMeta] = useState<ShellResponse | null>(null);
  // TODO(cleanup): прибрати прев'ю разом з `src/mocks/`, коли нові екрани прийдуть із сервера.
  const [chosen] = useState(isPreviewOn);
  const auto = !chosen && isPreviewAvailable() && serverMissing(meta);
  const preview = chosen || auto;
  return <DemoView key={preview ? 'preview' : 'live'} meta={meta} setMeta={setMeta} preview={preview} auto={auto} />;
}

function DemoView({ meta, setMeta, preview, auto }: { meta: ShellResponse | null; setMeta: (meta: ShellResponse) => void; preview: boolean; auto: boolean }) {
  const source = useMemo(() => (preview ? withPreview(vercelSource(setMeta, false)) : vercelSource(setMeta, true)), [preview, setMeta]);
  const { shell, pages, error, loaded, send } = useUiLayout(source, POLL_MS);
  const state = useLiveState(source);
  const offline = Boolean(error);

  if (!loaded || (!meta && !shell)) return <div className="s-loading">{offline ? 'Сервер Web UI недоступний' : 'MaControl…'}</div>;
  if (!shell) return <div className="s-loading">{`Інтерфейсу немає${meta?.reason ? ` — Upstash: ${meta.reason}` : ''}`}</div>;
  return (
    <AppStateProvider value={state}>
      {/* Чи можна слати, вирішує джерело: Vercel лише показує, інтерцептор прев'ю приймає події, як сервер. */}
      <ServerRuntimeProvider mode={source.send ? 'live' : 'readonly'} send={source.send ? send : undefined} notifyError={interceptorNotice}>
        <Shell
          shell={shell}
          pages={pages}
          banner={auto ? <AutoPreviewBanner /> : preview ? undefined : <SourceBanner meta={meta} offline={offline} />}
          sideNote={<ServerNote meta={meta} offline={offline} preview={preview} />}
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

/** Пінг вважається свіжим, поки не минуло два інтервали пульсу; інтервал невідомий — хвилина. */
const PING_FALLBACK_S = 60;

type ServerTone = 'ok' | 'warn' | 'danger' | 'off';

/**
 * Плашка стану сервера внизу сайдбару, як «Сервер активний» у Mac-аппці. Показується і в прев'ю: інтерцептор
 * підміняє лише записи, а стан сервера (пульс `ui:alive` з Upstash) читається справжній (owner, 2026-12-05).
 * Перезапуску й інших дій над сервером у вебі немає — лише стан.
 */
function ServerNote({ meta, offline, preview }: { meta: ShellResponse | null; offline: boolean; preview: boolean }) {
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
        {preview ? null : (
          <>
            <br />
            <small>Перегляд · керування лише у Web UI на Mac</small>
          </>
        )}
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

/** Прев'ю увімкнулось саме: без цього клік по моку легко прийняти за справжню дію на Mac. */
function AutoPreviewBanner() {
  return (
    <Banner
      title="Сервер від'єднаний — увімкнено прев'ю"
      details={["Прості налаштування змінюються лише в цьому вікні, решта дій у прев'ю не підтримується. На Mac нічого не йде."]}
    />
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
