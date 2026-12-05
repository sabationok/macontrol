'use client';
import { WEB_SESSION_IDLE_OPTIONS, type WebLoginBody, type WebSessionIdleMinutes } from '@macontrol/contracts';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { AgentError } from '@/live/pairing/agent-api';
import { pathForNext } from '@/live/redirects/next-step';
import { safeNextPath } from '@/live/redirects/safe-next';
import { isPreviewAvailable, setPreview } from '@/mocks/preview-flag';
import { SoloPage } from '@/shell/solo-page';
import { Button, Field, Panel, Section, Select, TextInput } from '@sabationok/umbra-ui';
import { webAuthApi } from './web-auth-api';

const DEFAULT_IDLE: WebSessionIdleMinutes = 5;

const ERROR_TEXT: Record<string, string> = {
  INVALID_PASSWORD: 'Неправильний пароль.',
  TOO_MANY_ATTEMPTS: 'Забагато спроб. Спробуй за 15 хвилин.',
  PASSWORD_NOT_SET: 'Пароль ще не задано. Задай його на Mac: MaControl → Підключення → «Ключі аппки» → «Пароль Web UI».',
};

/** Де живе вхід: агент на Mac (tailnet) чи сервер Vercel-збірки. Форма та сама, різні API, тексти й куди вести після. */
export interface LoginTarget {
  login: (body: WebLoginBody) => Promise<unknown>;
  /** Вибір «вийти після бездіяльності»: лише там, де сервер веде бездіяльність сесії. */
  idle: boolean;
  /** Куди вести після входу, коли `next` немає або він чужий. */
  home: string;
  footer: string;
  errors?: Record<string, string>;
  /** Прев'ю без пароля: лише читання, запис фіктивний. Без цього кнопки «Прев'ю» внизу немає. */
  openPreview?: (next: string) => void;
}

const AGENT_TARGET: LoginTarget = {
  login: (body) => webAuthApi.login(body),
  idle: true,
  home: '/app',
  footer: 'Пароль задається на Mac у «Ключах аппки», щонайменше 12 символів.',
};

const IDLE_OPTIONS = WEB_SESSION_IDLE_OPTIONS.map((minutes) => ({ value: String(minutes), label: `Вийти після ${minutes} хв` }));

/**
 * `/app/login/`: вхід паролем. За замовчуванням — сполучений пристрій (tailnet): пароль перевіряє агент на Mac, він же
 * ставить `mc_session`. Vercel-збірка передає свій `target`.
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
      // Вхід паролем — повний режим із записом, не прев'ю.
      setPreview(false);
      router.replace(next);
    } catch (e) {
      const err = e as AgentError;
      // Пристрій не сполучений (немає mc_device): вхід паролем нічого не дасть, потрібен QR.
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
              {target.idle && (
              <Field id="login-idle" label="Після бездіяльності" hint="Після цього часу без дій вхід гасне.">
                <Select
                  id="login-idle"
                  label="Вийти після бездіяльності"
                  value={String(idleMinutes)}
                  options={IDLE_OPTIONS}
                  onChange={(value) => setIdleMinutes(Number(value) as WebSessionIdleMinutes)}
                />
              </Field>
              )}
              <Button type="submit" variant="accent" busy={pending} disabled={!password}>
                Увійти
              </Button>
            </div>
          </Panel>
        </Section>
      </form>
      {/* TODO(cleanup): прибрати разом з `src/mocks/`, коли нові екрани прийдуть із сервера. Прев'ю є всюди, крім проду. */}
      {isPreviewAvailable() && target.openPreview && (
        <div className="u-preview-entry">
          <span>Прев'ю без пароля: лише перегляд, нові екрани на тестових даних, запису немає.</span>
          <Button
            type="button"
            onClick={() => {
              setPreview(true);
              target.openPreview?.(next);
            }}
          >
            Прев'ю
          </Button>
        </div>
      )}
    </SoloPage>
  );
}
