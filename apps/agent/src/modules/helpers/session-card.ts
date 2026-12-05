import { defineProps, showUnless, showWhen } from '@macontrol/contracts';
import type { SessionCardState, SessionPlan, StatePath, UiButton, UiButtons, UiTimer, UiTone } from '@macontrol/contracts';
import type { ModuleContext } from '../types/mac-module';

/**
 * Гілка сесії в AppState і шляхи її кінця й початку. Таймер і кнопки перемикаються за нею через `show` / `bind`,
 * тож layout сторінки не залежить від того, чи сесія йде.
 */
export interface SessionStatePaths {
  session: 'sessions.awake' | 'sessions.sleeper';
  until: StatePath;
  from: StatePath;
}

/** Шляхи фази й залишку сесії (пауза) у гілці `session`. */
export function sessionPhasePaths(session: SessionStatePaths['session']) {
  return session === 'sessions.awake'
    ? {
        running: showWhen('sessions.awake.phase', 'running'),
        paused: showWhen('sessions.awake.phase', 'paused'),
        remaining: 'sessions.awake.remainingSeconds' as const,
      }
    : {
        running: showWhen('sessions.sleeper.phase', 'running'),
        paused: showWhen('sessions.sleeper.phase', 'paused'),
        remaining: 'sessions.sleeper.remainingSeconds' as const,
      };
}

/** Кнопки сесії, що йде: id груп і підпис стопу (Sleeper — «Скасувати»). */
export interface SessionRunButtons {
  module: string;
  session: SessionStatePaths['session'];
  /** id групи, поки сесія йде; група на паузі — `<id>-paused`. */
  id: string;
  stop: string;
}

/**
 * Таймер і кнопки сесії модуля (Awake, Sleeper): однакова поведінка, різні тексти й колір. Що з них видно, вирішує
 * стейт: `live.<module>.card` (`sessionCardLive`) і гілка сесії; layout від стану Mac не залежить.
 */
export interface SessionCard {
  module: string;
  paths: SessionStatePaths;
  tone: UiTone;
  timerId: string;
  buttonsId: string;
  /** Чому сесію зараз не почати (бракує дозволу): «Старт» тоді неактивний. Зупинити можна завжди. */
  blocked?: string | null;
  texts: {
    running: string;
    /** Перед часом кінця під відліком: «Не спить до» → «Не спить до 14:30». */
    untilCaption: string;
    /** Підпис без сесії перед часом кінця тієї, яку запустить «Старт»: «Старт — до» → «Старт — до 18:40». */
    planCaption: string;
    stop: string;
  };
}

/** Шлях `live.<module>.<key>` картки сесії. */
function livePath(module: string, key: 'card' | 'plan'): StatePath {
  return `live.${module}.${key}`;
}

/** Картку показано, коли `live.<module>.card` — `state`. */
function cardShow(module: string, state: SessionCardState) {
  return showWhen(livePath(module, 'card'), state);
}

/**
 * Живі значення картки сесії (`live.<module>.card` і `.plan`): яку картку показати і що запустить «Старт». Час кінця
 * плану рахує таймер клієнта, тож щохвилини тут нічого не міняється.
 */
export function sessionCardLive(online: boolean, hasSession: boolean, plan: SessionPlan): { card: SessionCardState; plan: SessionPlan } {
  return { card: hasSession ? 'session' : online ? 'idle' : 'offline', plan };
}

/** План «Старту»: вкладка «Час» — кінець о `until`, інакше — тривалість. */
export function sessionPlan(ctx: ModuleContext, seconds: () => number): SessionPlan {
  return ctx.setting<string>('mode') === 'time' ? { clock: ctx.setting<string>('until') } : { seconds: seconds() };
}

/**
 * Три таймери, видно один: Mac офлайн — сірий «—»; без сесії — план «Старту» (тривалість і кінець за годинником
 * клієнта); поки сесія йде — відлік, кінець і початок зі стейту.
 */
export function sessionTimerNodes(card: SessionCard): UiTimer[] {
  const { paths, timerId: id, module } = card;
  return [
    { id: `${id}-offline`, type: 'timer', value: '—', caption: 'Mac офлайн', tone: 'gray', show: cardShow(module, 'offline') },
    {
      id: `${id}-idle`,
      type: 'timer',
      value: '—',
      planCaption: card.texts.planCaption,
      tone: 'gray',
      show: cardShow(module, 'idle'),
      bind: defineProps<UiTimer>({ plan: livePath(module, 'plan') }),
    },
    {
      // Йде і на паузі: на паузі `until` — null, рендерер показує застиглий `remainingSeconds`.
      id,
      type: 'timer',
      value: card.texts.running,
      untilCaption: card.texts.untilCaption,
      tone: card.tone,
      show: showUnless(paths.session, 'null'),
      bind: defineProps<UiTimer>({ until: paths.until, from: paths.from, remainingSeconds: sessionPhasePaths(paths.session).remaining }),
    },
  ];
}

/**
 * «Старт» без сесії і сірий «Старт», поки Mac офлайн (недоступне видно сірим, не ховається). `blocked` — бракує
 * дозволу: тоді обидва сірі.
 */
export function sessionStartButtons(module: string, id: string, blocked?: string | null): UiButtons[] {
  const start = (disabled: boolean): UiButton => ({ id: 'start', label: 'Старт', variant: 'filled', disabled, action: { module, name: 'start' } });
  return [
    { id, type: 'buttons', buttons: [start(Boolean(blocked))], show: cardShow(module, 'idle') },
    { id: `${id}-offline`, type: 'buttons', buttons: [start(true)], show: cardShow(module, 'offline') },
  ];
}

/**
 * Дві кнопки завжди (owner, 2026-12-04): без сесії — «Старт»; поки йде — «Стоп | Пауза»; на паузі — «Стоп |
 * Продовжити» (залишок часу з паузи, нові налаштування сесії). Без підтверджень (owner, 2026-11-28).
 */
export function sessionButtons(card: SessionCard): UiButtons[] {
  const { module, paths } = card;
  return [
    ...sessionStartButtons(module, card.buttonsId, card.blocked),
    ...sessionRunButtons({ module, session: paths.session, id: `${card.buttonsId}-run`, stop: card.texts.stop }, card.blocked),
  ];
}

/** «Стоп | Пауза» поки сесія йде і «Стоп | Продовжити» на паузі: картка сесії і меню Dock. */
export function sessionRunButtons(spec: SessionRunButtons, blocked?: string | null): UiButtons[] {
  const { module, session } = spec;
  const phase = sessionPhasePaths(session);
  const stop: UiButton = { id: 'stop', label: spec.stop, variant: 'destructive', action: { module, name: 'stop' } };
  const pause: UiButton = { id: 'pause', label: 'Пауза', variant: 'filled', action: { module, name: 'pause' } };
  const resume: UiButton = {
    id: 'resume',
    label: 'Продовжити',
    variant: 'filled',
    disabled: Boolean(blocked),
    action: { module, name: 'resume' },
  };
  return [
    { id: spec.id, type: 'buttons', buttons: [stop, pause], show: phase.running },
    { id: `${spec.id}-paused`, type: 'buttons', buttons: [stop, resume], show: phase.paused },
  ];
}

