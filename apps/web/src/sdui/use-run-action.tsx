'use client';
import { isShown } from '@macontrol/contracts';
import type { UiAction, UiActionButton, UiButton, UiConfirm, UiDurationSpec, UiEvent, UiForm, UiFormField, UiMenuItem, UiSettingChange } from '@macontrol/contracts';
import { Fragment, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Badge, Button, Select, type ButtonVariant } from '@sabationok/umbra-ui';
import { Modal } from '@/ui-shim/Modal';
import { TimeField } from '@/ui-shim/TimeField';
import { dialogs } from './dialogs';
import { useBusySend } from './event-scope';
import { fieldError } from './field-error';
import { restoreSessionDraft, takeSessionDraft } from './session-draft';

export interface RunnableAction {
  label: string;
  action: UiAction;
  variant: ButtonVariant;
  confirm?: UiConfirm;
  form?: UiForm;
  /** Шле чернетку сесії свого модуля (`UiActionButton.draft`). */
  draft?: boolean;
}

/** Колір старої кнопки: лише filled і destructive відрізняються, решта — default. */
export function buttonVariant(button: UiButton): ButtonVariant {
  return button.variant === 'filled' ? 'accent' : button.variant === 'destructive' ? 'danger' : 'default';
}

export function fromButton(button: UiActionButton): RunnableAction {
  return {
    label: button.label,
    action: button.action,
    variant: buttonVariant(button),
    confirm: button.confirm ? { title: button.label, text: button.confirm, ok: button.label } : undefined,
    draft: button.draft,
  };
}

export function fromMenuItem(item: UiMenuItem): RunnableAction {
  return { label: item.label, action: item.action, variant: item.variant, confirm: item.confirm, form: item.form };
}

/**
 * Запуск дії з підтвердженням або формою. Повертає `run`, діалог, який треба вставити в розмітку, і `busy`:
 * поки дія летить, кнопка-тригер стає лоадером. Помилку показує зона (підпис секції або тост); форма з помилкою
 * лишається відкритою і показує текст сервера.
 */
export function useRunAction(): [(item: RunnableAction) => void, ReactNode, boolean] {
  const { send, busy } = useBusySend();
  const [pending, setPending] = useState<RunnableAction | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const close = () => setPending(null);
  const eventOf = (item: RunnableAction, extra?: Record<string, string>, value?: UiSettingChange[]): UiEvent => ({
    type: 'action',
    action: { ...item.action, params: { ...item.action.params, ...extra } },
    ...(value ? { value } : {}),
  });
  const fire = (item: RunnableAction) => {
    close();
    // «Старт» / «Продовжити»: вибори рядків сесії йдуть разом із дією; не пройшла — чернетка повертається.
    const draft = item.draft ? takeSessionDraft(item.action.module) : undefined;
    void send(eventOf(item, undefined, draft), item.label).then((error) => {
      if (error && draft) restoreSessionDraft(draft);
    });
  };
  const submit = async (item: RunnableAction, values: Record<string, string>) => {
    setFormError(null);
    const error = await send(eventOf(item, values), item.label);
    if (error) setFormError(error);
    else close();
  };
  const run = (item: RunnableAction) => {
    if (busy) return;
    setFormError(null);
    if (item.form) setPending(item);
    else if (item.confirm) {
      const { title, text, ok } = item.confirm;
      void dialogs.confirm({ title, text, ok, variant: item.variant === 'default' ? 'accent' : item.variant }).then(({ confirmed }) => confirmed && fire(item));
    } else fire(item);
  };

  let dialog: ReactNode = null;
  if (pending?.form) {
    dialog = <FormDialog item={pending} form={pending.form} busy={busy} error={formError} onClose={close} onSubmit={(values) => void submit(pending, values)} />;
  }
  // Форма теж глобальна (owner, 2026-12-09): над усім вікном, не в рамці картки, яка (через backdrop-filter) стала б
  // контейнером для fixed-оверлею. Підтвердження йде пресетом `dialogs.confirm`.
  return [run, dialog ? createPortal(dialog, document.body) : null, busy];
}

const DURATION_UNIT_MINUTES = { min: 1, hour: 60, day: 1440 } as const;
const DURATION_UNIT_LABEL = { min: 'хв', hour: 'год', day: 'дн' } as const;

/** Найбільша одиниця, у яку значення (хвилини) ділиться націло. */
function splitMinutes(total: number, units: UiDurationSpec['units']): { amount: number; unit: UiDurationSpec['units'][number] } {
  const sorted = [...units].sort((a, b) => DURATION_UNIT_MINUTES[b] - DURATION_UNIT_MINUTES[a]);
  const unit = sorted.find((item) => total > 0 && total % DURATION_UNIT_MINUTES[item] === 0) ?? sorted[sorted.length - 1] ?? 'min';
  return { amount: total / DURATION_UNIT_MINUTES[unit], unit };
}

/** Поле тривалості: число, одиниця і «вимкнено» (значення '0'); у форму йдуть хвилини рядком. */
function DurationField({ id, spec, value, onChange }: { id: string; spec: UiDurationSpec; value: string; onChange: (minutes: string) => void }) {
  const minutes = Number(value) || 0;
  const off = minutes === 0 && !!spec.off;
  const [unit, setUnit] = useState(() => splitMinutes(minutes, spec.units).unit);
  const amount = minutes / DURATION_UNIT_MINUTES[unit];
  const set = (nextAmount: number, nextUnit = unit) => onChange(String(Math.round(nextAmount * DURATION_UNIT_MINUTES[nextUnit])));
  return (
    <div className="u-duration">
      {off ? (
        <span className="u-row-value">{spec.off}</span>
      ) : (
        <>
          <span className="u-input-control">
            <input id={id} className="u-input" type="number" inputMode="decimal" min={1} value={Number.isFinite(amount) ? String(amount) : ''} onChange={(event) => set(Number(event.target.value))} />
          </span>
          <Select
            id={`${id}-unit`}
            label="Одиниця"
            value={unit}
            options={spec.units.map((item) => ({ value: item, label: DURATION_UNIT_LABEL[item] }))}
            onChange={(next) => {
              setUnit(next as typeof unit);
              set(amount, next as typeof unit);
            }}
          />
        </>
      )}
      {spec.off ? (
        <Button size="sm" variant="ghost" onClick={() => onChange(off ? String(spec.minMinutes) : '0')}>
          {off ? 'Задати' : spec.off}
        </Button>
      ) : null}
    </div>
  );
}

/** Короткий числовий ввід (тривалість або число з `max` до п'яти знаків) — компактний рядок: назва ліворуч, вузьке поле праворуч. */
function isCompactField(f: UiFormField): boolean {
  if (f.kind === 'duration' || f.kind === 'time') return true;
  return f.kind === 'number' && f.max !== undefined && String(f.max).length <= 5;
}

export function FormDialog({ item, form, busy, error: serverError, onClose, onSubmit }: { item?: RunnableAction; form: UiForm; busy: boolean; error: string | null; onClose: () => void; onSubmit: (values: Record<string, string>) => void }) {
  // Поля, яких контекст виклику не просить (`show` над `ctx.*` = параметри дії), не існують ні для вводу, ні для перевірки.
  const fields = form.fields.filter((f) => isShown({ ctx: item?.action.params }, f.show));
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.name, f.value ?? f.options?.[0]?.value ?? ''])));
  const [touched, setTouched] = useState(false);
  const { send } = useBusySend();
  const errors = Object.fromEntries(
    fields.map((f) => {
      const v = values[f.name] ?? '';
      if (f.kind === 'action') return [f.name, null];
      if (f.kind === 'duration' && f.duration) {
        const minutes = Number(v);
        if (minutes === 0 && f.duration.off) return [f.name, null];
        return [f.name, minutes >= f.duration.minMinutes && minutes <= f.duration.maxMinutes ? null : (f.limitLabel ?? 'Поза межами')];
      }
      if (f.required && !v.trim()) return [f.name, 'Обовʼязкове поле'];
      if (f.minLength && v.length < f.minLength) return [f.name, `Щонайменше ${f.minLength} символів`];
      if (f.sameAs && v !== values[f.sameAs]) return [f.name, 'Значення не збігаються'];
      if (f.kind === 'number' && (v.trim() || f.required)) {
        const error = fieldError('number', v, f.min, f.max);
        return [f.name, error ?? (f.step === 1 && !Number.isInteger(Number(v)) ? 'Введи ціле число' : null)];
      }
      return [f.name, null];
    }),
  ) as Record<string, string | null>;
  const valid = Object.values(errors).every((e) => e === null);

  const renderField = (f: UiFormField) => {
    const id = item ? `form-${item.action.module}-${item.action.name}-${f.name}` : `form-${f.name}`;
    const error = touched || (f.sameAs && values[f.name]) ? errors[f.name] : null;
    const optionNote = f.kind === 'select' ? f.options?.find((option) => option.value === values[f.name])?.note : undefined;
    const set = (v: string) => setValues((p) => ({ ...p, [f.name]: v }));
    // Підказка поля — лише в підказці біля назви, не рядком під полем (owner, 2026-12-11).
    const tip = [optionNote, f.note, f.hint].filter(Boolean).join(' ');
    const info = tip ? <span className="u-field-info" title={tip} aria-label={tip}>ⓘ</span> : null;
    const compact = isCompactField(f);
    return (
      <div key={f.name} className="u-field" data-compact={compact ? 'true' : undefined} data-error={error ? 'true' : undefined}>
        {f.kind === 'action' && f.action ? (
          <div className="u-form-action">
            <label>
              {f.label}
              {info}
            </label>
            <Button
              size="sm"
              variant={f.action.variant}
              onClick={() => {
                const act = f.action as UiMenuItem;
                const fire = () => void send({ type: 'action', action: { ...act.action, params: { ...act.action.params, ...item?.action.params } } }, act.label);
                if (act.confirm) void dialogs.confirm({ title: act.confirm.title, text: act.confirm.text, ok: act.confirm.ok, variant: act.variant === 'default' ? 'accent' : act.variant }).then(({ confirmed }) => confirmed && fire());
                else fire();
              }}
            >
              {f.action.label}
            </Button>
          </div>
        ) : (
          <>
            <label htmlFor={id}>
              {f.label}
              {info}
            </label>
            {f.kind === 'select' ? (
              <Select id={id} label={f.label} value={values[f.name] ?? ''} options={f.options ?? []} onChange={set} />
            ) : f.kind === 'time' ? (
              <TimeField value={values[f.name] || undefined} title={f.label} confirmLabel={f.confirmLabel} onConfirm={set} />
            ) : f.kind === 'duration' && f.duration ? (
              <DurationField id={id} spec={f.duration} value={values[f.name] ?? ''} onChange={set} />
            ) : (
              <span className="u-input-control">
                <input
                  id={id}
                  className="u-input"
                  type={f.kind === 'password' ? 'password' : f.kind === 'url' ? 'url' : f.kind === 'number' ? 'number' : 'text'}
                  inputMode={f.kind === 'number' ? 'decimal' : undefined}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  placeholder={f.placeholder}
                  value={values[f.name] ?? ''}
                  onChange={(event) => set(event.target.value)}
                />
                {f.unit ? <span className="u-input-unit">{f.unit}</span> : null}
              </span>
            )}
          </>
        )}
        {error ? <small>{error}</small> : null}
      </div>
    );
  };

  return (
    <Modal
      title={form.title ?? item?.label ?? ''}
      badge={form.badge ? <Badge label={form.badge} tone="accent" /> : undefined}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>Скасувати</Button>
          <Button
            variant="accent"
            busy={busy}
            onClick={() => {
              setTouched(true);
              if (valid) onSubmit(Object.fromEntries(fields.filter((f) => f.kind !== 'action').map((f) => [f.name, values[f.name] ?? ''])));
            }}
          >
            {form.submit ?? 'Зберегти'}
          </Button>
        </>
      }
    >
      <form
        style={{ display: 'grid', gap: 12 }}
        onSubmit={(event) => {
          event.preventDefault();
          setTouched(true);
          if (valid && !busy) onSubmit(Object.fromEntries(fields.filter((f) => f.kind !== 'action').map((f) => [f.name, values[f.name] ?? ''])));
        }}
      >
        {form.subtitle ? <p className="u-form-sub">{form.subtitle}</p> : null}
        {fields.map((f, index) => (
          <Fragment key={f.name}>
            {f.section && f.section !== fields[index - 1]?.section ? <div className="u-form-section">{f.section}</div> : null}
            {renderField(f)}
          </Fragment>
        ))}
        {serverError ? (
          <p className="u-form-error" role="alert">
            {serverError}
          </p>
        ) : null}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
