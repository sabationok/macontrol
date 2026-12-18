'use client';
import type { AccessPathInfo, PairingConfirmation } from '@macontrol/contracts';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { AppStateProvider, type AppStateStore } from '@/sdui/app-state-store';
import { dismissNotice, markNoticeShown, shouldShowNotice } from '@/instance-state/notice';
import { dialogs } from '@/sdui/dialogs';
import { ServerRuntimeProvider, type ErrorNotifier } from '@/sdui/runtime';
import { Banner, Shell } from '@/shell/app-shell';
import { SoloPage, StatusPage } from '@/shell/solo-page';
import { Button, Panel, Section } from '@sabationok/umbra-ui';
import { ButtonStack } from '@/ui-shim/ButtonStack';
import { ClampText } from '@/ui-shim/ClampText';
import { CodeDisplay } from '@/ui-shim/CodeDisplay';
import { pairingFailureText } from './pairing/pairing-failure-text';
import { useDevicePairing } from './pairing/use-device-pairing';
import { localSource, type UiSource } from './sources';
import { setDebugSender, syncDebugRecording } from './debug-reporter';
import { isTailnetHost } from './tailnet-host';
import { useLiveState } from './use-live-state';
import { DataSourcesProvider, useDataSources } from '@/sdui/node-data-context';
import { useUiLayout } from './use-ui-layout';
import { SessionGate } from './web-auth/session-gate';
import { LoginFormPage, type LoginTarget } from './web-auth/login-form-page';
import { accessApi } from './web-auth/web-auth-api';

const PAIRING_TEXT = {
  unpaired: {
    label: 'Потрібне сполучення',
    footer: 'Цей пристрій ще не сполучений з Mac. Відскануй QR у MaControl на Mac → «Пристрої» або сполучи кодом.',
  },
  denied: { label: 'Сполучення відхилено', footer: 'На Mac натиснули «Відхилити». Щоб спробувати знову, візьми новий код або відскануй QR.' },
};

const SOURCE = localSource();

/** Сервер не дає писати в цей пристрій (сполучений без «Керування»): текст того самого шапки і тосту. */
const VIEW_ONLY_TEXT = 'Лише перегляд — керування вмикається на Mac у списку пристроїв';

const viewOnlyNotice: ErrorNotifier = (error) =>
  (error as { code?: unknown } | null)?.code === 'DEVICE_VIEW_ONLY' ? { kind: 'warning', title: VIEW_ONLY_TEXT, detail: '' } : null;

/**
 * Інший пристрій у LAN без сполучення: пароль йому нічого не дає, лише QR із Mac або код, який Mac показує в «Це ви?».
 * Вхід паролем без сполучення є лише у браузері на самому Mac (`loopbackTarget`).
 */
function lanUnpairedTarget(pairByCode: () => void): LoginTarget {
  return {
    login: () => Promise.reject(Object.assign(new Error('Not a paired device'), { code: 'NOT_PAIRED', status: 403 })),
    idle: false,
    home: '/app',
    footer: 'Сполучи цей пристрій з Mac: відскануй QR у MaControl на Mac → «Пристрої» або візьми код.',
    errors: { NOT_PAIRED: 'Цей пристрій ще не сполучений з Mac. Відскануй QR у MaControl на Mac → «Пристрої» або візьми код.' },
    alternative: { label: 'Сполучити кодом', onClick: pairByCode },
  };
}

/** Браузер на самому Mac: пароль Web UI відкриває сесію (кука) без сполучення. */
function loopbackTarget(onSignedIn: () => void): LoginTarget {
  return {
    login: async (body) => {
      await accessApi.localLogin(body.password);
      onSignedIn();
    },
    idle: false,
    home: '/app',
    footer: 'Пароль Web UI задається на Mac у «Ключах аппки».',
  };
}

/**
 * Локальний Web UI (агент на Mac віддає цю статичну збірку). Tailscale (`*.ts.net`): кукі й пароль через агента.
 * LAN і цей Mac у браузері: шифрований канал, пристрій сполучається через QR, далі вхід підписом паролю. В обох —
 * та сама сесія з бездіяльністю. Показуємо лише те, що дав сервер.
 */
export function LocalApp() {
  const [tailnet] = useState(isTailnetHost);
  if (tailnet) return <SignedIn />;
  return <LanApp />;
}

function LanApp() {
  const { status, failure, pairingStart, pairByCode, forget } = useDevicePairing();
  // Браузер на цьому Mac увійшов паролем: сесія (кука) є, ключа пристрою немає.
  const [loopbackIn, setLoopbackIn] = useState(false);
  const paired = status === 'paired';
  const path = useAccessPath(!paired && status !== 'checking');
  const loginTarget = useMemo(() => (path === 'loopback' ? loopbackTarget(() => setLoopbackIn(true)) : lanUnpairedTarget(pairByCode)), [path, pairByCode]);
  if (paired) return <SignedIn onForget={forget} />;
  if (loopbackIn) return <SignedIn />;
  if (status === 'checking' || !path) return <SoloPage />;
  if (status === 'unpaired') {
    return (
      <Suspense fallback={<SoloPage />}>
        <LoginFormPage target={loginTarget} />
      </Suspense>
    );
  }
  if (status === 'waiting' && pairingStart) {
    // Провайдери — це кнопки з посиланням (вхід через бота); Mac у списку немає, він питає сам.
    const providers = pairingStart.confirm.filter((entry) => entry.link);
    return (
      <SoloPage>
        <Section
          title="Підтверди вхід"
          trailing={<Button size="sm" variant="ghost" onClick={forget}>Скасувати</Button>}
          footer={<ClampText>Звір код на Mac і натисни «Дозволити».</ClampText>}
        >
          <Panel>
            <CodeDisplay code={pairingStart.code} />
          </Panel>
        </Section>
        {providers.length > 0 ? (
          <Section title="Увійти через">
            <Panel>
              <ButtonStack>
                {providers.map((entry) => (
                  <ProviderButton key={entry.adapter} entry={entry} />
                ))}
              </ButtonStack>
            </Panel>
          </Section>
        ) : null}
      </SoloPage>
    );
  }
  if (status === 'waiting') {
    return (
      <StatusPage
        label="Підтверди на Mac"
        value={pairingStart?.code}
        footer={
          pairingStart
            ? 'На Mac з’явилось питання «Це ви?» з цим кодом. Звір його й натисни «Дозволити», і Web UI відкриється тут сам.'
            : 'На Mac з’явилось питання «Це ви?». Натисни «Дозволити», і Web UI відкриється тут сам.'
        }
        action={pairingStart ? <Button size="sm" variant="ghost" onClick={forget}>Скасувати</Button> : undefined}
      />
    );
  }
  const text = status === 'failed' ? pairingFailureText(failure) : PAIRING_TEXT[status === 'denied' ? 'denied' : 'unpaired'];
  return <StatusPage {...text} action={<Button size="sm" onClick={pairByCode}>Новий код</Button>} />;
}

/**
 * Кнопка входу через провайдера. Перед переходом — діалог поверх аппки, якщо пояснення (`notice`) за своєю політикою
 * ще треба показати (`shouldShowNotice`); показ фіксує `markNoticeShown`. Галочка «Більше не показувати»
 * (`notice.dontAskAgain`) є лише для `untilDismissed` і `remindAfter`; відмову пише `dismissNotice` тільки коли діалог
 * підтверджено з галочкою (не на «Скасувати»). Без `notice` — діалог як раніше. Сервер політику не знає.
 */
function ProviderButton({ entry }: { entry: PairingConfirmation }) {
  const open = async () => {
    if (!entry.link) return;
    const notice = entry.notice;
    if (!notice || shouldShowNotice(notice)) {
      if (notice) markNoticeShown(notice.id);
      const remembers = notice?.policy === 'untilDismissed' || notice?.policy === 'remindAfter';
      const { confirmed, dontAskAgain } = await dialogs.confirm({
        title: notice?.title ?? `Вхід через ${entry.title}`,
        text: notice?.text ?? entry.hint,
        ok: 'Відкрити',
        ...(notice?.dontAskAgain && remembers ? { dontAskAgain: { label: notice.dontAskAgain.label } } : {}),
        copy: notice?.copy,
      });
      if (!confirmed) return;
      if (notice && remembers && notice.dontAskAgain && dontAskAgain) dismissNotice(notice.id);
    }
    window.location.assign(entry.link);
  };
  return (
    <Button variant="ghost" onClick={() => void open()}>
      {entry.title}
    </Button>
  );
}

/** Шлях запиту до агента (`/api/devices/path`): що він бачить, а не ім'я хоста в адресі. Недоступний агент — як чужий пристрій. */
function useAccessPath(enabled: boolean): AccessPathInfo['path'] | null {
  const [path, setPath] = useState<AccessPathInfo['path'] | null>(null);
  useEffect(() => {
    if (!enabled || path) return;
    let cancelled = false;
    accessApi
      .path()
      .then((info) => !cancelled && setPath(info.path))
      .catch(() => !cancelled && setPath('lan'));
    return () => {
      cancelled = true;
    };
  }, [enabled, path]);
  return path;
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


function SignedIn({ onForget }: { onForget?: () => void }) {
  return (
    <SessionGate>
      {(logout) => (
        <LocalUi
          source={SOURCE}
          onLeave={logout}
          leaveLabel="Вийти"
          onForget={onForget}
        />
      )}
    </SessionGate>
  );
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
        </ServerRuntimeProvider>
      </DataSourcesProvider>
    </AppStateProvider>
  );
}
