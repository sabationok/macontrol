'use client';
import { useEffect, useRef } from 'react';
import { Button } from '@sabationok/umbra-ui';
import type { DevicePairingRequest } from '@macontrol/contracts';
import { dialogs } from '@/sdui/dialogs';
import { toasts } from '@/sdui/toasts';
import { Modal } from '@/ui-shim/Modal';
import type { AgentError } from './agent-api';
import { approvalsApi } from './approvals-api';
import { requestText } from './request-text';
import { usePendingKey } from './use-pending-key';

/**
 * «Це ви?» над будь-якою приватною сторінкою: новий пристрій просить сполучення — діалог «Відхилити» / «Дозволити».
 * Чи цей браузер може відповідати, вирішує сервер (налаштування точки входу «Хто дозволяє»), перша відповідь виграє:
 * відповіли деінде або запит протух — діалог закривається сам. Escape лише ховає діалог, не відповідає.
 */
export function ApprovalsHost() {
  const pendingKey = usePendingKey();
  const open = useRef(new Map<string, () => void>());
  const hidden = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;
    const sync = (requests: DevicePairingRequest[]) => {
      const ids = new Set(requests.map((request) => request.id));
      for (const [id, close] of open.current) if (!ids.has(id)) { close(); open.current.delete(id); }
      for (const id of hidden.current) if (!ids.has(id)) hidden.current.delete(id);
      for (const request of requests) {
        if (open.current.has(request.id) || hidden.current.has(request.id)) continue;
        open.current.set(request.id, dialogs.open((close) => <AskModal request={request} onDone={(answered) => {
          close();
          open.current.delete(request.id);
          if (!answered) hidden.current.add(request.id);
        }} />));
      }
    };
    if (!pendingKey) sync([]);
    else approvalsApi.get().then((snapshot) => { if (!cancelled) sync(snapshot.allowed ? snapshot.requests : []); }, () => undefined);
    return () => { cancelled = true; };
  }, [pendingKey]);

  useEffect(() => () => { for (const close of open.current.values()) close(); }, []);
  return null;
}

function AskModal({ request, onDone }: { request: DevicePairingRequest; onDone: (answered: boolean) => void }) {
  const answer = (approve: boolean) => {
    onDone(true);
    approvalsApi.answer(request.id, approve).catch((error: AgentError) => {
      // 404: відповіли деінде або запит протух — нічого не робимо.
      if (error.status !== 404) toasts.show('error', 'Відповідь не дійшла', error.message);
    });
  };
  return (
    <Modal
      title="Це ви?"
      onClose={() => onDone(false)}
      actions={
        <>
          <Button variant="ghost" onClick={() => answer(false)}>Відхилити</Button>
          <Button variant="accent" onClick={() => answer(true)}>Дозволити</Button>
        </>
      }
    >
      <p>Новий пристрій просить доступ до MaControl: {requestText(request)}</p>
    </Modal>
  );
}
