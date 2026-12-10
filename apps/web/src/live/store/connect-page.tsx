'use client';
import { STORE_MIN_PASSWORD, STORE_PREFIX_PATTERN, type StorePrefixList } from '@macontrol/contracts';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { SoloPage, StatusPage } from '@/shell/solo-page';
import { Button, Field, Panel, Row, Section, TextInput } from '@sabationok/umbra-ui';
import { storeApi, StoreApiError } from './store-api';

const DEFAULT_TTL_DAYS = 90;

/** Куди піде код: лише хост і порт, щоб власник бачив, що це його комп'ютер. */
function redirectHost(uri: string | null): string | null {
  try {
    const url = new URL(uri ?? '');
    return url.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname) ? url.host : null;
  } catch {
    return null;
  }
}

/**
 * `/app/connect`: клієнт (агент MaControl) відкрив браузер із `prefix`, `redirect_uri` (loopback), `state` і PKCE.
 * Власник вводить пароль префікса — або створює префікс, поки є вільні місця, — і сторінка переходить назад на
 * клієнта з одноразовим кодом. Усе перевіряє сервер; тут лише форма.
 */
export function ConnectPage() {
  const query = useSearchParams();
  const prefix = query.get('prefix') ?? '';
  const host = redirectHost(query.get('redirect_uri'));
  const client = query.get('client_name') || 'Клієнт';
  const valid = STORE_PREFIX_PATTERN.test(prefix) && host && query.get('state') && query.get('code_challenge') && query.get('code_challenge_method') === 'S256';

  const [list, setList] = useState<StorePrefixList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [ttlDays, setTtlDays] = useState(String(DEFAULT_TTL_DAYS));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!valid) return;
    storeApi.list().then(setList, (e: StoreApiError) => setLoadError(e.message));
  }, [valid]);

  if (!valid) return <StatusPage label="Посилання неповне" footer="Відкрий підключення ще раз з аппки MaControl." />;
  if (loadError) return <StatusPage label="Сховище недоступне" footer={loadError} />;
  if (!list) return <StatusPage label="Завантаження…" />;

  const exists = list.prefixes.some((p) => p.name === prefix);
  const canCreate = !exists && list.free > 0;
  if (!exists && !canCreate) {
    return <StatusPage label="Немає місця для нового префікса" footer={`Префікса «${prefix}» немає, а всі місця зайняті. Звільни місце на сторінці «Сховище».`} />;
  }

  const mismatch = canCreate && repeat.length > 0 && repeat !== password;
  const ready = canCreate ? password.length >= STORE_MIN_PASSWORD && repeat === password : password.length > 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || !ready) return;
    setPending(true);
    setError(null);
    try {
      const { redirect } = await storeApi.authorize({
        prefix,
        password,
        redirect_uri: query.get('redirect_uri'),
        state: query.get('state'),
        code_challenge: query.get('code_challenge'),
        code_challenge_method: 'S256',
        client_name: query.get('client_name'),
        create: canCreate ? { ttlDays: Number(ttlDays) } : null,
      });
      location.assign(redirect);
    } catch (e) {
      setError((e as StoreApiError).message);
      setPending(false);
    }
  };

  return (
    <SoloPage>
      <form onSubmit={submit}>
        <Section
          title={canCreate ? 'Новий префікс' : 'Підключення'}
          footer={canCreate ? `Вільних місць: ${list.free}. Пароль — щонайменше ${STORE_MIN_PASSWORD} символів; його знатиме лише цей сайт, у вигляді хешу.` : 'Після входу сайт поверне одноразовий код на цей комп’ютер.'}
          error={error}
        >
          <Panel>
            <Row label={client} hint="просить доступ до префікса" value={<b>{prefix}</b>} />
            <Row label="Повернення на" hint="лише цей комп’ютер" value={host} />
            <div className="store-form">
              <Field id="connect-password" label={canCreate ? 'Пароль префікса' : 'Пароль'}>
                <TextInput id="connect-password" type="password" autoComplete={canCreate ? 'new-password' : 'current-password'} autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              {canCreate && (
                <>
                  <Field id="connect-repeat" label="Ще раз" error={mismatch ? 'Паролі різні' : null}>
                    <TextInput id="connect-repeat" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
                  </Field>
                  <Field id="connect-ttl" label="TTL записів, днів" hint="Стільки живе запис, якому клієнт не задав свій TTL.">
                    <TextInput id="connect-ttl" type="number" min={1} max={365} value={ttlDays} onChange={(e) => setTtlDays(e.target.value)} />
                  </Field>
                </>
              )}
              <Button type="submit" variant="accent" busy={pending} disabled={!ready}>
                {canCreate ? 'Створити й дозволити' : 'Дозволити'}
              </Button>
            </div>
          </Panel>
        </Section>
      </form>
    </SoloPage>
  );
}
