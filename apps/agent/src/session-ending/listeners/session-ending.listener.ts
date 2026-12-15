import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { interval, type Subscription } from 'rxjs';
import { formatHhmm } from '../../common/format-hhmm';
import { MacBridgeService } from '../../mac-bridge/services/mac-bridge.service';
import { ModulesService } from '../../modules/modules.service';
import { ModuleEventsService } from '../../common/events/module-events.service';
import { ModuleNotifyEvent } from '../../common/events/module-notify.event';
import { ENDING_DEDUPE_WINDOW_SEC, SESSION_ENDING_LEAD_DEFAULT, SESSION_ENDING_LEAD_KEYS, SESSION_ENDING_POLL_MS } from '../constants/session-ending';
import { shouldWarnEnding } from '../helpers/should-warn-ending';

/** Сесія, що має кінець: ISO кінця і ISO початку (null — невідомо). */
interface EndingSession {
  end: string;
  start: string | null;
}

type EndingKind = 'awake' | 'sleep';

/**
 * Попередження про кінець сесії Awake і таймера сну. Стан Mac читає раз на `SESSION_ENDING_POLL_MS`;
 * сповіщення `ending.<kind>` публікує подією, а перемикачі й «Попереджати за» живуть у модулі telegram.
 */
@Injectable()
export class SessionEndingListener implements OnModuleInit, OnModuleDestroy {
  private _subscription: Subscription | null = null;
  /** Останній `end`, про який уже попередили, за видом сесії. Запис зникає, коли сесії немає. */
  private readonly _warned = new Map<EndingKind, string>();

  constructor(
    private readonly _bridge: MacBridgeService,
    private readonly _events: ModuleEventsService,
    private readonly _modules: ModulesService,
  ) {}

  onModuleInit() {
    this._subscription = interval(SESSION_ENDING_POLL_MS).subscribe(() => this._check());
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }

  private _check() {
    // `state` стає null, коли Mac мовчить: за застарілим знімком не попереджаємо і нічого не забуваємо.
    const mac = this._bridge.state;
    if (!mac) return;
    const now = Date.now();
    const awake = mac.active && mac.until ? { end: mac.until, start: mac.startedAt } : null;
    const sleep = mac.sleepAt ? { end: mac.sleepAt, start: mac.sleepStartedAt } : null;
    this._warnIfDue('awake', awake, this._leadMinutes('awake'), now);
    this._warnIfDue('sleep', sleep, this._leadMinutes('sleep'), now);
  }

  private _warnIfDue(kind: EndingKind, session: EndingSession | null, leadMinutes: number, now: number) {
    if (!session) {
      this._warned.delete(kind);
      return;
    }
    if (this._warned.get(kind) === session.end) return;
    if (!shouldWarnEnding({ end: session.end, start: session.start, now, leadMinutes })) return;

    this._warned.set(kind, session.end);
    const minutes = Math.ceil((Date.parse(session.end) - now) / 60_000);
    const until = formatHhmm(session.end) ?? '—';
    const title = kind === 'awake' ? `⏳ Awake: сесія скінчиться о ${until}` : `⏳ Sleeper: Mac засне о ${until}`;
    // Рестарт агента посеред вікна попередження не повторює його: ключ — вид сесії й її кінець.
    this._events.notify(new ModuleNotifyEvent({ source: 'ending', type: kind, title, fields: { minutes, until }, dedupe: { key: `ending.${kind}|${session.end}`, windowSec: ENDING_DEDUPE_WINDOW_SEC } }));
  }

  /** «Попереджати за» цього виду сесії з модуля telegram; нечислове значення — за замовчуванням. */
  private _leadMinutes(kind: EndingKind): number {
    const lead = this._modules.context('telegram').setting<number>(SESSION_ENDING_LEAD_KEYS[kind]);
    return typeof lead === 'number' && Number.isFinite(lead) ? lead : SESSION_ENDING_LEAD_DEFAULT;
  }
}
