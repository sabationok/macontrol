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
import { useLiveState } from './use-live-state';
import { useUiLayout } from './use-ui-layout';
import { LoginFormPage, type LoginTarget } from './web-auth/login-form-page';
import { SessionGate } from './web-auth/session-gate';
import { accessApi, isTailnetHost } from './web-auth/web-auth-api';

const PAIRING_TEXT = {
  unpaired: {
    label: 'Потрібне сполучення',
    footer: 'Цей пристрій ще не сполучений з Mac. Відскануй QR у MaControl на Mac → «Пристрої» або сполучи кодом.',
  },
  denied: { label: 'Сполучення відхилено', footer: 'На Mac натиснули «Відхилити». Щоб спробувати знову, візьми новий код або відскануй QR.' },
};

const TAILNET_SOURCE = localSource(null);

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

/** Браузер на самому Mac: пароль Web UI віддає токен пристрою без сполучення. */
function loopbackTarget(adopt: (token: string) => void): LoginTarget {
  return {
    login: async (body) => adopt((await accessApi.localLogin(body.password)).token),
    idle: false,
    home: '/app',
    footer: 'Пароль Web UI задається на Mac у «Ключах аппки», щонайменше 12 символів.',
  };
}

/**
 * Локальний Web UI (агент на Mac віддає цю статичну збірку). Tailscale (`*.ts.net`): кукі й пароль через агента.
 * LAN: сполучення з Mac, далі індекс роутів і сторінки з його API з токеном пристрою. Показуємо лише те, що дав сервер.
 */
export function LocalApp() {
  const [tailnet] = useState(isTailnetHost);
  if (tailnet) return <SessionGate>{(logout) => <LocalUi source={TAILNET_SOURCE} onLeave={logout} leaveLabel="Вийти" />}</SessionGate>;
  return <LanApp />;
}

function LanApp() {
  const { status, failure, token, pairingStart, pairByCode, adopt, forget } = useDevicePairing();
  const source = useMemo(() => (token ? localSource(token) : null), [token]);
  const path = useAccessPath(!token && status !== 'checking');
  const loginTarget = useMemo(() => (path === 'loopback' ? loopbackTarget(adopt) : lanUnpairedTarget(pairByCode)), [path, adopt, pairByCode]);
  if (status === 'checking' || (!source && !path)) return <SoloPage />;
  if (!source && (status === 'unpaired' || status === 'paired')) {
    return (
      <Suspense fallback={<SoloPage />}>
        <LoginFormPage target={loginTarget} />
      </Suspense>
    );
  }
  if (!source && status === 'waiting' && pairingStart) {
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
  if (!source && status === 'waiting') {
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
  if (!source) {
    const text = status === 'failed' ? pairingFailureText(failure) : PAIRING_TEXT[status === 'denied' ? 'denied' : 'unpaired'];
    return <StatusPage {...text} action={<Button size="sm" onClick={pairByCode}>Новий код</Button>} />;
  }
  return <LocalUi source={source} onLeave={forget} leaveLabel="Забути пристрій" />;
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

function LocalUi({ source, onLeave, leaveLabel }: { source: UiSource; onLeave: () => void; leaveLabel: string }) {
  // Стейт іде живим каналом окремо від сторінок: старт і стоп сесії міняють його, а не layout. Той самий канал
  // каже, коли сторінка змінилась; опитування немає.
  const state = useLiveState(source);
  const { shell, pages, error, disconnected, unauthorized, loaded, send, stale, reload, viewOnly } = useUiLayout(source, state);
  useDebugReporter(source, state);
  const leave = (
    <Button size="sm" variant="ghost" onClick={onLeave}>
      {leaveLabel}
    </Button>
  );

  let body;
  if (!loaded) body = <div className="s-loading">MaControl…</div>;
  // 401: агент працює, але цей пристрій більше не впізнає (відкликали на Mac або токен застарів).
  else if (unauthorized) body = <StatusPage label="Пристрій не впізнано" footer={`Mac більше не впізнає цей пристрій. Натисни «${leaveLabel}» і сполучи його знову через QR у MaControl на Mac → «Пристрої».`} action={leave} />;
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
      <ServerRuntimeProvider mode="live" send={send} notifyError={viewOnlyNotice}>
        {body}
      </ServerRuntimeProvider>
    </AppStateProvider>
  );
}
