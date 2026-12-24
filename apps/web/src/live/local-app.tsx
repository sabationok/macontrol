'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApprovalsHost } from './pairing/approvals-host';
import { AppStateProvider, type AppStateStore } from '@/sdui/app-state-store';
import { ServerRuntimeProvider, type ErrorNotifier } from '@/sdui/runtime';
import { Banner, Shell } from '@/shell/app-shell';
import { StatusPage } from '@/shell/solo-page';
import { Button } from '@sabationok/umbra-ui';
import { DataSourcesProvider, useDataSources } from '@/sdui/node-data-context';
import { deviceKeys } from './protection/device-keys';
import { resetProtection } from './protection/protected-fetch';
import { STEP_PATH } from './redirects/redirect-flows';
import { localSource, type UiSource } from './sources';
import { setDebugSender, syncDebugRecording } from './debug-reporter';
import { useLiveState } from './use-live-state';
import { useUiLayout } from './use-ui-layout';
import { useLogout } from './web-auth/private-guard';

const SOURCE = localSource();

/** Сервер не дає писати в цей пристрій (сполучений без «Керування»): текст того самого шапки і тосту. */
const VIEW_ONLY_TEXT = 'Лише перегляд — керування вмикається на Mac у списку пристроїв';

const viewOnlyNotice: ErrorNotifier = (error) =>
  (error as { code?: unknown } | null)?.code === 'DEVICE_VIEW_ONLY' ? { kind: 'warning', title: VIEW_ONLY_TEXT, detail: '' } : null;

/**
 * Локальний Web UI (агент на Mac віддає цю статичну збірку), головна сторінка приватної зони: сесію вже перевірив
 * `PrivateGuard`, вхід і сполучення живуть у гостьовій зоні. Показуємо лише те, що дав сервер.
 */
export function LocalApp() {
  const router = useRouter();
  const logout = useLogout();
  // Сполучений у LAN пристрій можна забути тут: ключ і конфіг захисту, далі знову сполучення. На Mac його відкликають окремо.
  const [paired] = useState(() => deviceKeys.device() !== null);
  const forget = () => {
    deviceKeys.forgetDevice();
    resetProtection();
    router.replace(STEP_PATH.pair);
  };
  return <LocalUi source={SOURCE} onLeave={logout} leaveLabel="Вийти" onForget={paired ? forget : undefined} />;
}

/** Звітник Debug шле через це саме джерело і лише поки сервер записує веб (`debug.live.recording.web`). */
function useDebugReporter(source: UiSource, state: AppStateStore) {
  useEffect(() => {
    setDebugSender(source.send ? (event) => source.send!(event) : null);
    const sync = () => syncDebugRecording(state.getSnapshot());
    sync();
    const unsubscribe = state.subscribe(sync);
    return () => {
      unsubscribe();
      setDebugSender(null);
    };
  }, [source, state]);
}


function LocalUi({ source, onLeave, leaveLabel, onForget }: { source: UiSource; onLeave: () => void; leaveLabel: string; onForget?: () => void }) {
  // Стейт іде живим каналом окремо від сторінок: старт і стоп сесії міняють його, а не layout. Той самий канал
  // каже, коли сторінка змінилась; опитування немає.
  const state = useLiveState(source);
  const dataSources = useDataSources(source, state);
  const { shell, pages, error, disconnected, unauthorized, loaded, send, stale, reload, viewOnly } = useUiLayout(source, state);
  useDebugReporter(source, state);
  const leave = (
    <Button size="sm" variant="ghost" onClick={onLeave}>
      {leaveLabel}
    </Button>
  );

  let body;
  if (!loaded) body = <div className="s-loading">MaControl…</div>;
  // 401: агент працює, але сесії вже немає (вийшла, відкликали пристрій на Mac).
  else if (unauthorized) {
    const again = onForget ? (
      <Button size="sm" variant="ghost" onClick={onForget}>
        Сполучити знову
      </Button>
    ) : leave;
    body = <StatusPage label="Вхід завершено" footer="Mac більше не пускає цей вхід. Увійди знову або сполучи пристрій через QR у MaControl на Mac → «Пристрої»." action={again} />;
  }
  else if (!shell && error) body = <StatusPage label="Сервер недоступний" value={error} footer="Агент MaControl на Mac не відповідає. Щойно канал знову підключиться, сторінка оновиться сама." action={leave} />;
  else if (!shell || shell.pages.length === 0) body = <StatusPage label="Mac офлайн або ще не надіслав інтерфейс" footer="Щойно агент на Mac надішле інтерфейс, він з’явиться тут." action={leave} />;
  else {
    const banner = (
      <>
        {viewOnly ? <Banner title={VIEW_ONLY_TEXT} /> : null}
        {error || disconnected ? (
          <Banner title="Немає зв’язку з сервером" details={[error ?? 'Живий канал обірвався, перепідключаюся.', 'Показано останній отриманий стан.']} />
        ) : stale ? (
          <Banner title="Сторінка оновилась" details={['Сервер змінив цю сторінку.']} action={<Button size="sm" onClick={() => void reload()}>Оновити</Button>} />
        ) : null}
      </>
    );
    body = <Shell shell={shell} pages={pages} trailing={leave} banner={banner} />;
  }

  return (
    <AppStateProvider value={state}>
      <DataSourcesProvider value={dataSources}>
        <ServerRuntimeProvider mode="live" send={send} notifyError={viewOnlyNotice}>
          {body}
          <ApprovalsHost />
        </ServerRuntimeProvider>
      </DataSourcesProvider>
    </AppStateProvider>
  );
}
