'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Panel, Row, Section } from '@sabationok/umbra-ui';
import type { DevicePairingApprovals } from '@macontrol/contracts';
import { remaining, useNow } from '@/sdui/countdown';
import { toasts } from '@/sdui/toasts';
import { CopyValue } from '@/ui-shim/CopyValue';
import { Notice } from '@/ui-shim/Notice';
import { QrCode } from '@/ui-shim/QrCode';
import type { AgentError } from './agent-api';
import { approvalsApi } from './approvals-api';
import { usePendingKey } from './use-pending-key';

/**
 * Вміст «Пристрої · Сполучити новий» у Web UI: QR і посилання для точки входу цього браузера, відлік коду і
 * «Новий код». Що показати, вирішує сервер (`GET api/devices/approvals`): не дозволено звідси або канал не працює —
 * його речення замість QR. Знімок береться заново, коли змінились запити або код протух.
 */
export function DevicePairContent() {
  const [snapshot, setSnapshot] = useState<DevicePairingApprovals | null>(null);
  const pendingKey = usePendingKey();
  const load = useCallback(() => {
    approvalsApi.get().then(setSnapshot, (error: AgentError) => toasts.show('error', 'Не вдалося отримати код', error.message));
  }, []);
  useEffect(load, [load, pendingKey]);

  const link = snapshot?.link?.url ? snapshot.link : null;
  const now = useNow(Boolean(link));
  const left = remaining(link?.expiresAt, now);
  // Код протух — один новий знімок на кожен `expiresAt`: при розбіжності годинників не крутимо запити по колу.
  const refetchedFor = useRef<string | null>(null);
  const expiresAt = link?.expiresAt ?? null;
  useEffect(() => {
    if (!expiresAt || left || refetchedFor.current === expiresAt) return;
    refetchedFor.current = expiresAt;
    load();
  }, [expiresAt, left, load]);

  const renew = () => {
    approvalsApi.resetCodes().then(setSnapshot, (error: AgentError) => toasts.show('error', 'Новий код не створено', error.message));
  };

  if (!snapshot) return null;
  if (!link) return <Notice tone="info" title="QR для сполучення" text={snapshot.note ?? ''} />;
  return (
    <Section footer="Відкрий посилання або скануй QR на новому пристрої. Він отримає доступ лише після «Дозволити».">
      <Panel>
        <QrCode value={link.url} />
        <Row label="Код діє" hint="Код одноразовий." value={<span>{left ?? '—'} <Button size="sm" variant="ghost" onClick={renew}>Новий код</Button></span>} />
        <CopyValue value={link.url} label="Посилання" />
      </Panel>
    </Section>
  );
}
