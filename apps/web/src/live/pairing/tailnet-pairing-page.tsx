'use client';
import type { AccessPathInfo, DevicePairingCodeStart, PairingConfirmation } from '@macontrol/contracts';
import { Button, LinkButton, Panel, Row, Section } from '@sabationok/umbra-ui';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { dismissNotice, markNoticeShown, shouldShowNotice } from '@/instance-state/notice';
import { STEP_PATH } from '@/live/redirects/redirect-flows';
import { dialogs } from '@/sdui/dialogs';
import { SoloPage, StatusPage } from '@/shell/solo-page';
import { callAgent } from './agent-api';
import { PAIRING_EXPIRED, toPairingFailure, type PairingFailure } from './pairing-failure';
import { pairingFailureText } from './pairing-failure-text';
import { requestPairing, requestPairingByProvider, takePairingLink } from './request-pairing';

type Status = 'checking' | 'scan' | 'starting' | 'waiting' | 'denied' | 'failed';

const PAIR_PATH = '/api/devices/pair';
const ENTER_PATH = '/api/devices/tailnet/enter';
const QR_HINT = 'Відскануй QR у MaControl на Mac → «Пристрої» → Tailscale.';
const TEXT = {
  waiting: { label: 'Підтверди на Mac', footer: 'На Mac з’явилось питання «Це ви?». Натисни «Дозволити», і Web UI відкриється тут сам.' },
  denied: { label: 'Сполучення відхилено', footer: 'На Mac натиснули «Відхилити». Щоб спробувати знову, відскануй QR ще раз.' },
};

export function TailnetPairingPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('checking');
  const [failure, setFailure] = useState<PairingFailure | null>(null);
  const [providers, setProviders] = useState<PairingConfirmation[]>([]);
  const [start, setStart] = useState<DevicePairingCodeStart>();
  const [providerError, setProviderError] = useState<string>();
  const lifetime = useRef<AbortController | null>(null);

  useEffect(() => {
    const run = new AbortController();
    lifetime.current = run;
    const isCancelled = () => run.signal.aborted;
    // The effect can be replayed before the browser's one-use QR code is consumed.
    queueMicrotask(async () => {
      if (isCancelled()) return;
      const { code } = takePairingLink();
      // Власник tailnet входить одразу (owner, 2026-12-22): сервер заводить пристрій і сесію без підтверджень.
      // Не вийшло (напр. «Нові пристрої: Заборонено») — лишається звичне сполучення нижче.
      if (!code) {
        try {
          await callAgent<{ status: 'approved' }>(ENTER_PATH, { method: 'POST', signal: run.signal });
          if (!isCancelled()) router.replace(STEP_PATH.dashboard);
          return;
        } catch {
          if (isCancelled()) return;
        }
      }
      if (!code) {
        setStatus('scan');
        try {
          const info = await callAgent<AccessPathInfo>('/api/devices/path', { signal: run.signal, cache: 'no-store' });
          if (!isCancelled() && info.path === 'tailnet') {
            setProviders(info.confirm.filter(({ adapter }) => adapter !== 'mac')
              .sort((a, b) => Number(b.adapter === 'telegram') - Number(a.adapter === 'telegram')));
          }
        } catch {
          if (!isCancelled()) setProviderError('Не вдалося завантажити способи підтвердження.');
        }
        return;
      }

      try {
        const poll = await requestPairing({ code }, PAIR_PATH, { onWaiting: () => setStatus('waiting'), isCancelled });
        if (!poll || isCancelled()) return;
        if (poll.status === 'approved') router.replace(STEP_PATH.dashboard);
        else if (poll.status === 'denied') setStatus('denied');
        else {
          setFailure(PAIRING_EXPIRED);
          setStatus('failed');
        }
      } catch (error) {
        if (isCancelled()) return;
        setFailure(toPairingFailure(error));
        setStatus('failed');
      }
    });
    return () => run.abort();
  }, [router]);

  const pair = async (entry: PairingConfirmation) => {
    const run = lifetime.current;
    if (!run) return;
    const isCancelled = () => run.signal.aborted;
    setFailure(null);
    setStatus('starting');
    setProviderError(undefined);
    try {
      if (!(await explainProvider(entry)) || isCancelled()) return;
      const poll = await requestPairingByProvider(entry.adapter, PAIR_PATH, {
        onCode: setStart,
        isCancelled,
      });
      if (!poll || isCancelled()) return;
      if (poll.status === 'approved') {
        router.replace(STEP_PATH.dashboard);
        return;
      }
      if (poll.status === 'denied') setProviderError('Сполучення відхилено.');
      else setFailure(PAIRING_EXPIRED);
    } catch (error) {
      if (!isCancelled()) setFailure(toPairingFailure(error));
    } finally {
      if (!isCancelled()) {
        setStart(undefined);
        setStatus('scan');
      }
    }
  };

  if (status === 'checking') return <SoloPage />;
  if (status === 'failed') return <StatusPage {...pairingFailureText(failure)} />;
  if (status !== 'scan' && status !== 'starting') return <StatusPage {...TEXT[status]} />;

  const confirmation = start?.confirm[0];
  if (start && confirmation) {
    return (
      <SoloPage>
        <Section title={`Підтверди в ${confirmation.title}`} footer={confirmation.hint}>
          <Panel>
            <Row label="Код" value={start.code} />
            {confirmation.link && (
              <LinkButton href={confirmation.link} target="_blank" rel="noopener noreferrer">Відкрити</LinkButton>
            )}
          </Panel>
        </Section>
      </SoloPage>
    );
  }
  const failureText = failure && pairingFailureText(failure);
  if (providers.length === 0 && !providerError && !failureText) return <StatusPage label="Потрібне сполучення" footer={QR_HINT} />;

  return (
    <SoloPage>
      <Section title="Підтвердити через" footer={QR_HINT}>
        <Panel>
          {failureText && <Row label={failureText.label} error={failureText.footer} />}
          {providerError && <Row label="Потрібне сполучення" error={providerError} />}
          {providers.map((entry) => (
            <Button key={entry.adapter} variant="ghost" disabled={status === 'starting'} onClick={() => void pair(entry)}>
              {entry.title}
            </Button>
          ))}
        </Panel>
      </Section>
    </SoloPage>
  );
}

async function explainProvider(entry: PairingConfirmation): Promise<boolean> {
  const notice = entry.notice;
  if (notice && !shouldShowNotice(notice)) return true;
  if (notice) markNoticeShown(notice.id);
  const preference = notice?.policy === 'untilDismissed' || notice?.policy === 'remindAfter'
    ? notice.dontAskAgain
    : undefined;
  const { confirmed, dontAskAgain } = await dialogs.confirm({
    title: `Підтвердження через ${entry.title}`,
    text: notice?.text ?? entry.hint,
    ok: 'Продовжити',
    dontAskAgain: preference,
  });
  if (confirmed && notice && preference && dontAskAgain) dismissNotice(notice.id);
  return confirmed;
}
