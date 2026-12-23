'use client';
import { WEB_SESSION_IDLE_OPTIONS, type WebSessionIdleMinutes } from '@macontrol/contracts';
import { signChallenge } from '@macontrol/channel';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { AgentError } from '@/live/pairing/agent-api';
import { pathForNext } from '@/live/redirects/next-step';
import { safeNextPath } from '@/live/redirects/safe-next';
import { SoloPage } from '@/shell/solo-page';
import { Button, Field, Panel, Row, Section, Select, TextInput } from '@sabationok/umbra-ui';
import { deviceKeys } from '@/live/protection/device-keys';
import { isTailnetHost } from '@/live/tailnet-host';
import { webAuthApi } from './web-auth-api';

const DEFAULT_IDLE: WebSessionIdleMinutes = 5;

const ERROR_TEXT: Record<string, string> = {
  INVALID_PASSWORD: 'Неправильний пароль.',
  TOO_MANY_ATTEMPTS: 'Забагато спроб. Спробуй за 15 хвилин.',
  PASSWORD_NOT_SET: 'Пароль ще не задано. Задай його на Mac: MaControl → Підключення → «Ключі аппки» → «Пароль Web UI».',
};

/** Що ввела людина. Куди і як це піде (підпис чи сам пароль), вирішує `LoginTarget`. */
export interface LoginInput {
  password: string;
  idleMinutes: WebSessionIdleMinutes;
}

/** Де живе вхід: агент на Mac чи сервер Vercel-збірки. Форма та сама, різні API, тексти й куди вести після. */
export interface LoginTarget {
  login: (input: LoginInput) => Promise<unknown>;
  /** Вибір «вийти після бездіяльності»: лише там, де сервер веде бездіяльність сесії. */
  idle: boolean;
  /** Куди вести після входу, коли `next` немає або він чужий. */
  home: string;
  footer: string;
  errors?: Record<string, string>;
  /** Другий шлях під «Увійти» (напр. сполучити кодом, коли пароль ще нічого не дасть). */
  alternative?: { label: string; onClick: () => void };
}

/**
 * Агент: challenge → підпис паролем у браузері (auth-by-sign) → лише підпис. Пароль у мережу не йде; challenge
 * одноразовий і прив'язаний до цього пристрою.
 */
const AGENT_TARGET: LoginTarget = {
  login: async ({ password, idleMinutes }) => {
    const challenge = await webAuthApi.challenge();
    // LAN: запити вже звірені з ключем сервера з QR, тож і підпис лише для цього Mac.
    const serverKey = isTailnetHost() ? null : deviceKeys.serverKey();
    const proof = await signChallenge(password, challenge, {
      expectPurpose: 'signin',
      expectSubject: 'owner',
      ...(serverKey ? { expectServer: `macontrol:${serverKey}` } : {}),
    });
    return webAuthApi.login({ proof, idleMinutes });
  },
  idle: true,
  home: '/app',
  footer: 'Пароль задається на Mac у «Ключах аппки».',
};

const IDLE_OPTIONS = WEB_SESSION_IDLE_OPTIONS.map((minutes) => ({ value: String(minutes), label: `${minutes} хв` }));

/**
 * `/app/login/`: вхід паролем. За замовчуванням — сполучений пристрій (LAN чи tailnet): агент перевіряє підпис і
 * відкриває сесію. Vercel-збірка передає свій `target`.
 */
export function LoginFormPage({ target = AGENT_TARGET }: { target?: LoginTarget }) {
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get('next'), target.home);
  const errorText = { ...ERROR_TEXT, ...target.errors };
  const [password, setPassword] = useState('');
  const [idleMinutes, setIdleMinutes] = useState<WebSessionIdleMinutes>(DEFAULT_IDLE);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || !password) return;
    setPending(true);
    setError(null);
    try {
      await target.login({ password, idleMinutes });
      router.replace(next);
    } catch (e) {
      const err = e as AgentError;
      // Пристрій не сполучений: вхід паролем нічого не дасть, потрібен QR.
      if (err.next?.type === 'pair') return router.replace(pathForNext(err.next, next));
      setError(err.code ? (errorText[err.code] ?? err.message) : 'Сервер недоступний.');
      setPending(false);
    }
  };

  return (
    <SoloPage>
      <form onSubmit={submit}>
        <Section title="Вхід" footer={target.footer} error={error}>
          <Panel>
            <div style={{ display: 'grid', gap: 14, padding: 14 }}>
              <Field id="login-password" label="Пароль">
                <TextInput
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  autoFocus
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>
            </div>
            {target.idle && (
              <Row
                label="Вихід без дій"
                value={
                  <Select
                    id="login-idle"
                    label="Вийти після бездіяльності"
                    value={String(idleMinutes)}
                    options={IDLE_OPTIONS}
                    onChange={(value) => setIdleMinutes(Number(value) as WebSessionIdleMinutes)}
                  />
                }
              />
            )}
            <div style={{ display: 'grid', gap: 14, padding: 14 }}>
              <Button type="submit" variant="accent" busy={pending} disabled={!password}>
                Увійти
              </Button>
              {target.alternative && (
                <Button type="button" variant="ghost" onClick={target.alternative.onClick}>
                  {target.alternative.label}
                </Button>
              )}
            </div>
          </Panel>
        </Section>
      </form>
    </SoloPage>
  );
}
