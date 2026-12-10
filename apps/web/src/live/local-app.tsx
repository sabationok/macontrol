'use client';
import { useState } from 'react';
import { AppStateProvider } from '@/sdui/app-state-store';
import { ServerRuntimeProvider } from '@/sdui/runtime';
import { Banner, Shell } from '@/shell/app-shell';
import { SoloPage, StatusPage } from '@/shell/solo-page';
import { Button } from '@sabationok/umbra-ui';
import { useDevicePairing, type PairingStatus } from './pairing/use-device-pairing';
import { localSource, type UiSource } from './sources';
import { isTailnetHost } from './tailnet-host';
import { useLiveState } from './use-live-state';
import { useUiLayout } from './use-ui-layout';
import { SessionGate } from './web-auth/session-gate';

const PAIRING_TEXT: Record<Exclude<PairingStatus, 'checking' | 'paired'>, { label: string; footer: string }> = {
  unpaired: {
    label: 'Потрібне сполучення',
    footer: 'Цей пристрій ще не сполучений з Mac. Відскануй QR у MaControl на Mac → «Пристрої».',
  },
  waiting: { label: 'Підтверди на Mac', footer: 'На Mac з’явилось питання «Це ви?». Натисни «Дозволити», і Web UI відкриється тут сам.' },
  denied: { label: 'Сполучення відхилено', footer: 'На Mac натиснули «Відхилити». Щоб спробувати знову, відскануй QR ще раз.' },
  failed: { label: 'Посилання застаріло', footer: 'Код діє дві хвилини і лише раз. Відскануй новий QR у MaControl на Mac → «Пристрої».' },
};

const SOURCE = localSource();

/** Як часто локальний Web UI звіряє індекс і сторінку на екрані з агентом (запит з ETag, незмінне — 304). */
const POLL_MS = 2000;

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

/** Спершу сполучення (QR → «Дозволити» на Mac), далі як усюди: сесія або вхід. */
function LanApp() {
  const { status, forget } = useDevicePairing();
  if (status === 'checking') return <SoloPage />;
  if (status === 'paired') return <SignedIn onForget={forget} />;
  return <StatusPage {...PAIRING_TEXT[status]} />;
}

function LocalUi({ source, onLeave, leaveLabel, onForget }: { source: UiSource; onLeave: () => void; leaveLabel: string; onForget?: () => void }) {
  // Стейт іде живим каналом окремо від сторінок: старт і стоп сесії міняють його, а не layout. Той самий канал
  // каже, коли сторінка змінилась; без нього індекс опитується.
  const state = useLiveState(source);
  const { shell, pages, error, unauthorized, loaded, send, stale, reload } = useUiLayout(source, POLL_MS, state);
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
  else if (!shell && error) body = <StatusPage label="Сервер недоступний" value={error} footer="Агент MaControl на Mac не відповідає. Сторінка спробує знову сама." action={leave} />;
  else if (!shell || shell.pages.length === 0) body = <StatusPage label="Mac офлайн або ще не надіслав інтерфейс" footer="Щойно агент на Mac надішле інтерфейс, він з’явиться тут." action={leave} />;
  else {
    const banner = error ? (
      <Banner title="Сервер недоступний" details={[error, 'Показано останній отриманий стан.']} />
    ) : stale ? (
      <Banner title="Сторінка оновилась" details={['Сервер змінив цю сторінку.']} action={<Button size="sm" onClick={() => void reload()}>Оновити</Button>} />
    ) : undefined;
    body = <Shell shell={shell} pages={pages} trailing={leave} banner={banner} />;
  }

  return (
    <AppStateProvider value={state}>
      <ServerRuntimeProvider mode="live" send={send}>
        {body}
      </ServerRuntimeProvider>
    </AppStateProvider>
  );
}
