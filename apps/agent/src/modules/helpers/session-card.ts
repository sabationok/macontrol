import { defineProps, showUnless, showWhen } from '@macontrol/contracts';
import type { SessionCardState, SessionPlan, SessionStartState, StatePath, UiButton, UiButtons, UiNode, UiNotice, UiRow, UiTimer, UiTimerSource, UiTone } from '@macontrol/contracts';
import { NO_SESSION_END, type SessionEndView } from '../../mac-sessions/helpers/format-clock';
import type { ModuleContext } from '../types/mac-module';

/**
 * Гілка сесії в AppState і шляхи її кінця й початку. Таймер і кнопки перемикаються за нею через `show` / `bind`,
 * тож layout сторінки не залежить від того, чи сесія йде.
 */
export interface SessionStatePaths {
  session: 'awake.session' | 'sleep.session';
  until: StatePath;
  from: StatePath;
}

/** Шляхи фази й залишку сесії (пауза) у гілці `session`. */
export function sessionPhasePaths(session: SessionStatePaths['session']) {
  return session === 'awake.session'
    ? {
        /** Сесія є: йде або на паузі. */
        active: showWhen('awake.session.phase', 'running', 'paused'),
        running: showWhen('awake.session.phase', 'running'),
        paused: showWhen('awake.session.phase', 'paused'),
        remaining: 'awake.session.remainingSeconds' as const,
      }
    : {
        active: showWhen('sleep.session.phase', 'running', 'paused'),
        running: showWhen('sleep.session.phase', 'running'),
        paused: showWhen('sleep.session.phase', 'paused'),
        remaining: 'sleep.session.remainingSeconds' as const,
      };
}

/** Кнопки сесії, що йде: id груп і підпис стопу (Sleeper — «Скасувати»). */
export interface SessionRunButtons {
  module: string;
  session: SessionStatePaths['session'];
  /** id групи, поки сесія йде; група на паузі — `<id>.paused`. */
  id: string;
  stop: string;
}

/**
 * Таймер і кнопки сесії модуля (Awake, Sleeper): однакова поведінка, різні тексти й колір. Що з них видно, вирішує
 * стейт: `<module>.view.card` (`sessionCardLive`) і гілка сесії; layout від стану Mac не залежить.
 */
export interface SessionCard {
  module: string;
  paths: SessionStatePaths;
  tone: UiTone;
  timerId: string;
  buttonsId: string;
  texts: {
    running: string;
    /** Перед часом кінця під відліком: «Не спить до» → «Не спить до 14:30». */
    untilCaption: string;
    /** Підпис без сесії перед часом кінця тієї, яку запустить «Старт»: «Старт — до» → «Старт — до 18:40». */
    planCaption: string;
    stop: string;
  };
  /**
   * Рядок «Тривалість» над «Старт» (чернетка сесії, `target: 'session'`): ключ і секунди кожного варіанта. Таймер без
   * сесії бере тривалість звідси одразу після вибору, до запиту на сервер.
   */
  duration: { key: string; seconds: Record<string, number> };
}

/** Шлях `<module>.view.<key>` картки сесії. */
function viewPath(module: string, key: 'card' | 'plan' | 'start' | 'blocked' | 'endAt' | 'endDay' | 'endIn'): StatePath {
  return `${module}.view.${key}` as StatePath;
}

/**
 * Живі значення картки сесії (`<module>.view.card`, `.plan`, `.start`, `.blocked`, `.endAt`, `.endDay`, `.endIn`): яку картку показати, що запустить
 * «Старт», чи його можна натиснути і чому ні. Дозвіл рахується тут, а не в layout: layout збирається раз, а воркер
 * звітує дозволи вже після старту сервера. Час кінця плану рахує таймер клієнта, тож щохвилини тут нічого не міняється.
 */
export function sessionCardLive(
  online: boolean,
  hasSession: boolean,
  plan: SessionPlan,
  blocked: string | null = null,
  end: SessionEndView = NO_SESSION_END,
): { card: SessionCardState; plan: SessionPlan; start: SessionStartState; blocked: string | null } & SessionEndView {
  const start: SessionStartState = hasSession ? 'none' : online && !blocked ? 'enabled' : 'disabled';
  return { card: hasSession ? 'session' : online ? 'idle' : 'offline', plan, start, blocked, ...(hasSession ? end : NO_SESSION_END) };
}

/**
 * Плашка «Сесію не запустити» з причиною (`<module>.view.blocked`) згори сторінки, над карткою; без причини її не
 * видно. Статус, а не рядок налаштувань.
 */
export function sessionBlockedNotice(module: string): UiNotice {
  return {
    id: 'no-permission',
    type: 'notice',
    variant: 'warn',
    icon: { symbol: 'lock.fill', tone: 'red' },
    title: 'Сесію не запустити',
    text: '',
    show: showUnless(viewPath(module, 'blocked'), 'null'),
    bind: defineProps<UiNotice>({ text: viewPath(module, 'blocked') }),
  };
}

/** План «Старту»: вкладка «Час» — кінець о `until`, інакше — тривалість. */
export function sessionPlan(ctx: ModuleContext, seconds: () => number): SessionPlan {
  return ctx.setting<string>('draft.mode') === 'until' ? { clock: ctx.setting<string>('draft.until') } : { seconds: seconds() };
}

/**
 * Один таймер картки (owner, 2026-12-10): джерела чисел — дані, перше з умовою, що збігається зі стейтом. Сесія йде —
 * відлік зі стейту; пауза — застиглий залишок; без сесії — план «Старту» (тривалість з форми старту, кінець за
 * годинником клієнта); Mac офлайн — сірий «—».
 */
export function sessionTimerNodes(card: SessionCard): UiTimer[] {
  const { paths, timerId: id, module } = card;
  const phase = sessionPhasePaths(paths.session);
  const sources: UiTimerSource[] = [
    {
      when: phase.running,
      tone: card.tone,
      variant: { kind: 'countdown', until: paths.until, from: paths.from, caption: card.texts.untilCaption, value: card.texts.running },
    },
    { when: phase.paused, tone: card.tone, variant: { kind: 'paused', remaining: phase.remaining } },
    {
      // Not «idle» but «not offline»: a stopped session goes straight to the plan, even for the one patch where the
      // card still says `session` while the session is gone.
      when: showUnless(viewPath(module, 'card'), 'offline'),
      tone: 'gray',
      variant: {
        kind: 'plan',
        plan: viewPath(module, 'plan'),
        caption: card.texts.planCaption,
        draft: { module, key: card.duration.key, target: 'session', power: 'current' },
        seconds: card.duration.seconds,
      },
    },
    { tone: 'gray', variant: { kind: 'fixed', value: '—', caption: 'Mac офлайн' } },
  ];
  return [{ id, type: 'timer', value: '—', sources }];
}

/**
 * «Додати» і «До» (owner, 2026-12-16): поки сесія йде чи на паузі. «Додати» — один рядок із контролом `choice`
 * (`+15 хв`…`+2 г`); «До» — поле часу, значення — кінець сесії зі стейту (`<module>.view.endAt`), підтвердження шле
 * `endAt`. Дії рахує сервер. Безстрокова сесія: рішення 2026-12-16, не зроблено (`docs/session-time-spec.md`).
 */
export function sessionTimeRows(card: SessionCard): UiNode[] {
  const { module, paths } = card;
  const show = sessionPhasePaths(paths.session).active;
  const option = (id: string, label: string, minutes: number) => ({ id, label, action: { module, name: 'extend', params: { minutes } } });
  const add: UiRow = {
    id: 'add',
    type: 'row',
    label: 'Додати',
    icon: { symbol: 'plus.circle', tone: card.tone },
    show,
    control: {
      type: 'choice',
      options: [option('m15', '+15 хв', 15), option('m30', '+30 хв', 30), option('m60', '+1 г', 60), option('m120', '+2 г', 120)],
    },
  };
  const until: UiRow = {
    id: 'until',
    type: 'row',
    label: 'До',
    icon: { symbol: 'clock', tone: card.tone },
    show,
    control: { type: 'time', action: { module, name: 'endAt' }, confirmLabel: 'Змінити' },
    bind: defineProps<UiRow>({ value: viewPath(module, 'endAt'), valueDay: viewPath(module, 'endDay'), valueIn: viewPath(module, 'endIn') }),
  };
  return [add, until];
}

/** «Старт» без сесії і сірий «Старт», поки Mac офлайн або бракує дозволу (недоступне видно сірим, не ховається). */
export function sessionStartButtons(module: string, id: string): UiButtons[] {
  // Вибори рядків сесії (тривалість, розширені) до старту живуть у клієнті й ідуть разом зі «Старт» (`draft`).
  const start = (disabled: boolean): UiButton => ({ id: 'start', label: 'Старт', variant: 'filled', disabled, draft: true, action: { module, name: 'start' } });
  const startShow = (state: SessionStartState) => showWhen(viewPath(module, 'start'), state);
  return [
    { id, type: 'buttons', buttons: [start(false)], show: startShow('enabled') },
    { id: `${id}.disabled`, type: 'buttons', buttons: [start(true)], show: startShow('disabled') },
  ];
}

/**
 * Дві кнопки завжди (owner, 2026-12-04): без сесії — «Старт»; поки йде — «Стоп | Пауза»; на паузі — «Стоп |
 * Продовжити» (залишок часу з паузи, нові налаштування сесії). Без підтверджень (owner, 2026-11-28).
 */
export function sessionButtons(card: SessionCard): UiButtons[] {
  const { module, paths } = card;
  return [
    ...sessionStartButtons(module, card.buttonsId),
    ...sessionRunButtons({ module, session: paths.session, id: `${card.buttonsId}.run`, stop: card.texts.stop }),
  ];
}

/** «Стоп | Пауза» поки сесія йде і «Стоп | Продовжити» на паузі: картка сесії і меню Dock. */
export function sessionRunButtons(spec: SessionRunButtons): UiButtons[] {
  const { module, session } = spec;
  const phase = sessionPhasePaths(session);
  const stop: UiButton = { id: 'stop', label: spec.stop, variant: 'destructive', action: { module, name: 'stop' } };
  const pause: UiButton = { id: 'pause', label: 'Пауза', variant: 'filled', action: { module, name: 'pause' } };
  const resume: UiButton = {
    id: 'resume',
    label: 'Продовжити',
    variant: 'filled',
    // На паузі розширені налаштування теж чернетка клієнта: йдуть разом із «Продовжити».
    draft: true,
    action: { module, name: 'resume' },
  };
  return [
    { id: spec.id, type: 'buttons', buttons: [stop, pause], show: phase.running },
    { id: `${spec.id}.paused`, type: 'buttons', buttons: [stop, resume], show: phase.paused },
  ];
}

