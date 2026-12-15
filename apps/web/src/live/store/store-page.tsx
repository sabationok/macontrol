'use client';
import { STORE_MIN_PASSWORD, STORE_PREFIX_PATTERN, type StoreKeysPage, type StorePrefixDetails, type StorePrefixList } from '@macontrol/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { SoloPage, StatusPage } from '@/shell/solo-page';
import { Button, EmptyState, Field, Panel, Row, Section, TextInput } from '@sabationok/umbra-ui';
import { Modal } from '@/ui-shim/Modal';
import { DAY_SECONDS, formatDate, formatTtl, storeApi, StoreApiError } from './store-api';

const message = (e: unknown) => (e instanceof StoreApiError ? e.message : 'Помилка сховища');

/**
 * `/app/store`: префікси міні-стору. Список і вільні місця видно всім; усе інше в префіксі — після його пароля
 * (сервер ставить cookie на дві години). Сторінка лише показує й надсилає — правила перевіряє сервер.
 */
export function StorePage() {
  const [list, setList] = useState<StorePrefixList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const reload = useCallback(() => storeApi.list().then(setList, (e) => setError(message(e))), []);
  useEffect(() => void reload(), [reload]);

  if (error && !list) return <StatusPage label="Сховище недоступне" footer={error} />;
  if (!list) return <StatusPage label="Завантаження…" />;

  return (
    <SoloPage>
      <Section title="Сховище" footer={`Префіксів: ${list.prefixes.length}, вільних місць: ${list.free}.`}>
        <Panel>
          {list.prefixes.length === 0 && <EmptyState text="Префіксів ще немає" />}
          {list.prefixes.map((p) => (
            <Row
              key={p.name}
              label={p.name}
              hint={`створено ${formatDate(p.createdAt)}`}
              value={
                <Button variant="ghost" onClick={() => setOpen(open === p.name ? null : p.name)}>
                  {open === p.name ? 'Згорнути' : 'Відкрити'}
                </Button>
              }
            />
          ))}
        </Panel>
      </Section>
      {open && <PrefixView key={open} prefix={open} onRemoved={() => (setOpen(null), void reload())} />}
      {list.free > 0 && <CreateForm onCreated={(name) => (setOpen(name), void reload())} />}
    </SoloPage>
  );
}

function CreateForm({ onCreated }: { onCreated: (name: string) => void }) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [ttlDays, setTtlDays] = useState('90');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const nameOk = STORE_PREFIX_PATTERN.test(name);
  const ready = nameOk && password.length >= STORE_MIN_PASSWORD && repeat === password;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || pending) return;
    setPending(true);
    setError(null);
    try {
      await storeApi.create(name, password, Number(ttlDays));
      onCreated(name);
    } catch (e) {
      setError(message(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <Section title="Новий префікс" footer={`Назва — малі латинські літери, цифри й дефіс. Пароль — щонайменше ${STORE_MIN_PASSWORD} символів.`} error={error}>
        <Panel>
          <div className="store-form">
            <Field id="store-name" label="Назва" error={name && !nameOk ? 'Недопустима назва' : null}>
              <TextInput id="store-name" value={name} onChange={(e) => setName(e.target.value.trim().toLowerCase())} placeholder="macontrol-dev" />
            </Field>
            <Field id="store-password" label="Пароль">
              <TextInput id="store-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field id="store-repeat" label="Ще раз" error={repeat && repeat !== password ? 'Паролі різні' : null}>
              <TextInput id="store-repeat" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
            </Field>
            <Field id="store-ttl" label="TTL записів, днів">
              <TextInput id="store-ttl" type="number" min={1} max={365} value={ttlDays} onChange={(e) => setTtlDays(e.target.value)} />
            </Field>
            <Button type="submit" variant="accent" busy={pending} disabled={!ready}>
              Створити
            </Button>
          </div>
        </Panel>
      </Section>
    </form>
  );
}

/** Один префікс: вхід паролем, далі TTL, пароль, токени, ключі й видалення. */
function PrefixView({ prefix, onRemoved }: { prefix: string; onRemoved: () => void }) {
  const [details, setDetails] = useState<StorePrefixDetails | null>(null);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      storeApi.details(prefix).then(
        (d) => (setDetails(d), setLocked(false)),
        (e) => (e instanceof StoreApiError && e.code === 'UNAUTHORIZED' ? setLocked(true) : setError(message(e))),
      ),
    [prefix],
  );
  useEffect(() => void load(), [load]);

  if (locked) return <LoginForm prefix={prefix} onDone={load} />;
  if (!details) return <Section title={prefix} error={error}><Panel><Row label="Завантаження…" /></Panel></Section>;
  return <PrefixDetails details={details} onChange={setDetails} onLogout={() => (setDetails(null), setLocked(true))} onRemoved={onRemoved} />;
}

function LoginForm({ prefix, onDone }: { prefix: string; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || pending) return;
    setPending(true);
    setError(null);
    try {
      await storeApi.login(prefix, password);
      onDone();
    } catch (e) {
      setError(message(e));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <Section title={prefix} footer="Пароль префікса відкриває його на дві години в цьому браузері." error={error}>
        <Panel>
          <div className="store-form">
            <Field id={`login-${prefix}`} label="Пароль">
              <TextInput id={`login-${prefix}`} type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button type="submit" variant="accent" busy={pending} disabled={!password}>
              Відкрити
            </Button>
          </div>
        </Panel>
      </Section>
    </form>
  );
}

function PrefixDetails({ details, onChange, onLogout, onRemoved }: { details: StorePrefixDetails; onChange: (d: StorePrefixDetails) => void; onLogout: () => void; onRemoved: () => void }) {
  const prefix = details.name;
  const [ttlDays, setTtlDays] = useState(String(Math.round(details.defaultTtl / DAY_SECONDS)));
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [typed, setTyped] = useState('');

  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Section
        title={prefix}
        error={error}
        trailing={
          <Button variant="ghost" busy={busy === 'logout'} onClick={() => run('logout', () => storeApi.logout(prefix).then(onLogout))}>
            Закрити
          </Button>
        }
        footer="TTL діє на записи, яким клієнт не задав свій. Нова зміна пароля не відкликає токени — відклич їх нижче."
      >
        <Panel>
          <Row label="Створено" value={formatDate(details.createdAt)} />
          <div className="store-form">
            <Field id="prefix-ttl" label="TTL записів, днів">
              <TextInput id="prefix-ttl" type="number" min={1} max={365} value={ttlDays} onChange={(e) => setTtlDays(e.target.value)} />
            </Field>
            <Button busy={busy === 'ttl'} onClick={() => run('ttl', () => storeApi.update(prefix, { ttlDays: Number(ttlDays) }).then(onChange))}>
              Зберегти TTL
            </Button>
            <Field id="prefix-password" label="Новий пароль" hint={`щонайменше ${STORE_MIN_PASSWORD} символів`}>
              <TextInput id="prefix-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button
              disabled={password.length < STORE_MIN_PASSWORD}
              busy={busy === 'password'}
              onClick={() => run('password', () => storeApi.update(prefix, { password }).then((d) => (onChange(d), setPassword(''))))}
            >
              Змінити пароль
            </Button>
          </div>
        </Panel>
      </Section>

      <Section title="Токени" footer="Токен отримує клієнт після підключення; відкликаний перестає працювати одразу.">
        <Panel>
          {details.tokens.length === 0 && <EmptyState text="Підключених клієнтів немає" />}
          {details.tokens.map((t) => (
            <Row
              key={t.id}
              label={t.label || t.id}
              hint={formatDate(t.createdAt)}
              value={
                <Button
                  variant="warn"
                  busy={busy === `token:${t.id}`}
                  onClick={() => run(`token:${t.id}`, () => storeApi.revoke(prefix, t.id).then(() => onChange({ ...details, tokens: details.tokens.filter((x) => x.id !== t.id) })))}
                >
                  Відкликати
                </Button>
              }
            />
          ))}
        </Panel>
      </Section>

      <KeysList prefix={prefix} />

      <Section title="Небезпечно" footer="Видаляє префікс, усі його записи й токени. Місце звільняється.">
        <Panel>
          <Row label="Видалити префікс" value={<Button variant="danger" onClick={() => setConfirm(true)}>Видалити</Button>} />
        </Panel>
      </Section>

      {confirm && (
        <Modal
          title={`Видалити «${prefix}»?`}
          onClose={() => (setConfirm(false), setTyped(''))}
          actions={
            <>
              <Button variant="ghost" onClick={() => (setConfirm(false), setTyped(''))}>
                Скасувати
              </Button>
              <Button variant="danger" disabled={typed !== prefix} busy={busy === 'remove'} onClick={() => run('remove', () => storeApi.remove(prefix).then(onRemoved))}>
                Видалити
              </Button>
            </>
          }
        >
          <Field id="confirm-remove" label="Впиши назву префікса, щоб підтвердити">
            <TextInput id="confirm-remove" autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} />
          </Field>
        </Modal>
      )}
    </>
  );
}

function KeysList({ prefix }: { prefix: string }) {
  const [keys, setKeys] = useState<StoreKeysPage['keys']>([]);
  const [cursor, setCursor] = useState<string | null>('0');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const more = useCallback(
    async (from: string) => {
      setPending(true);
      setError(null);
      try {
        const page = await storeApi.keys(prefix, from);
        setKeys((prev) => (from === '0' ? page.keys : [...prev, ...page.keys]));
        setCursor(page.cursor === '0' ? null : page.cursor);
      } catch (e) {
        setError(message(e));
      } finally {
        setPending(false);
      }
    },
    [prefix],
  );
  useEffect(() => void more('0'), [more]);

  return (
    <Section
      title="Ключі"
      error={error}
      trailing={
        <Button variant="ghost" busy={pending} onClick={() => void more('0')}>
          Оновити
        </Button>
      }
      footer={cursor ? <Button variant="ghost" busy={pending} onClick={() => void more(cursor)}>Ще</Button> : undefined}
    >
      <Panel>
        {keys.length === 0 && !pending && <EmptyState text="Записів немає" />}
        {keys.map((k) => (
          <Row key={k.key} label={k.key} hint={k.type} value={formatTtl(k.ttl)} />
        ))}
      </Panel>
    </Section>
  );
}
