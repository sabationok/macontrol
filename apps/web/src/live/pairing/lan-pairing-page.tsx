'use client';
import type { PairingConfirmation } from '@macontrol/contracts';
import { Button, Panel, Section } from '@sabationok/umbra-ui';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { STEP_PATH } from '@/live/redirects/redirect-flows';
import { dismissNotice, markNoticeShown, shouldShowNotice } from '@/instance-state/notice';
import { dialogs } from '@/sdui/dialogs';
import { SoloPage, StatusPage } from '@/shell/solo-page';
import { ButtonStack } from '@/ui-shim/ButtonStack';
import { ClampText } from '@/ui-shim/ClampText';
import { CodeDisplay } from '@/ui-shim/CodeDisplay';
import { pairingFailureText } from './pairing-failure-text';
import { useDevicePairing } from './use-device-pairing';

const PAIRING_TEXT = {
  unpaired: {
    label: 'Потрібне сполучення',
    footer: 'Цей пристрій ще не сполучений з Mac. Відскануй QR у MaControl на Mac → «Пристрої» або сполучи кодом.',
  },
  denied: { label: 'Сполучення відхилено', footer: 'На Mac натиснули «Відхилити». Щоб спробувати знову, візьми новий код або відскануй QR.' },
};

/**
 * Сполучення цього пристрою в LAN (гостьова зона): код із QR Mac або «Сполучити кодом», далі «Це ви?» на Mac. Після
 * «Дозволити» — до аппки; її гард сам вирішить, чи ще потрібен вхід.
 */
export function LanPairingPage() {
  const router = useRouter();
  const { status, failure, pairingStart, pairByCode, forget } = useDevicePairing();
  useEffect(() => {
    if (status === 'paired') router.replace(STEP_PATH.dashboard);
  }, [status, router]);

  if (status === 'checking' || status === 'paired') return <SoloPage />;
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
        footer="На Mac з’явилось питання «Це ви?». Натисни «Дозволити», і Web UI відкриється тут сам."
      />
    );
  }
  const text = status === 'failed' ? pairingFailureText(failure) : PAIRING_TEXT[status === 'denied' ? 'denied' : 'unpaired'];
  const action = status === 'unpaired' ? 'Сполучити кодом' : 'Новий код';
  return <StatusPage {...text} action={<Button size="sm" onClick={pairByCode}>{action}</Button>} />;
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
