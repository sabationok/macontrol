import { Protect } from '../auth/decorators/protect.decorator';
import { Controller, Get, Logger, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { LiveMessage } from '@macontrol/contracts';
import { AppResponse } from '../common/app-response';
import { openLiveStream } from '../common/helpers/live-stream';
import { messageKind } from '../debug/helpers/message-kind';
import { stripDebugOps, stripDebugState } from '../debug/helpers/strip-debug-branch';
import { DebugRecorderService } from '../debug/services/debug-recorder.service';
import { sendCached } from '../modules/helpers/send-cached';
import { DataWatchService } from '../modules/data-watch.service';
import { WATCH_CLIENT_ID } from '../modules/dto/data-watch.dto';
import { LayoutUpdatesService } from '../modules/layout-updates.service';
import { LIVE_MAX_BUFFERED_BYTES, LIVE_MAX_STALL_MS } from './constants/live-stream-limits';
import { AppStateService } from './services/app-state.service';
import { UiNotifyService } from './services/ui-notify.service';

/** Web UI агента (LAN, Tailscale) бачить scope local, як і його сторінки. */
const SCOPE = 'local';
/** Пульс раз на стільки: проксі (Tailscale serve) не закриває тихе з'єднання, клієнт звіряє годинник (`clock`). */
const KEEPALIVE_MS = 25_000;

@Controller('api/ui')
export class AppStateController {
  private readonly _logger = new Logger(AppStateController.name);

  constructor(
    private readonly _state: AppStateService,
    private readonly _notify: UiNotifyService,
    private readonly _layouts: LayoutUpdatesService,
    private readonly _data: DataWatchService,
    private readonly _debug: DebugRecorderService,
  ) {}

  /** Повний AppState (scope local) з ETag `"local:state:<rev>"`. */
  @Protect('plain')
  @Get('state')
  getState(@Req() req: Request, @Res() res: Response) {
    const full = this._state.full(SCOPE);
    sendCached(req, res, `${SCOPE}:state:${full.rev}`, AppResponse.ok(full));
  }

  /**
   * Живий канал Web UI: NDJSON, по рядку `LiveMessage`. Першим — `state.full`, далі `state.patch` з `rev` +1, `notify` і
   * `layout.updated` (сторінку клієнт тягне сам). Пропуск `rev` на клієнті — він перепідключається і знову отримує повний стейт.
   */
  @Protect('plain')
  @Get('live')
  live(@Req() req: Request, @Res() res: Response, @Query('client') client?: string) {
    const stream = openLiveStream(req, res, {
      contentType: 'application/x-ndjson; charset=utf-8',
      maxBufferedBytes: LIVE_MAX_BUFFERED_BYTES,
      maxStallMs: LIVE_MAX_STALL_MS,
      logger: this._logger,
    });
    const write = (message: LiveMessage) => {
      this._record(message);
      return stream.write(`${JSON.stringify(message)}\n`);
    };
    // `serverTime` ставиться в мить відправки (не в `full()`): кешована відповідь `GET state` мала б старий час.
    write({ type: 'state.full', ...this._state.full(SCOPE), serverTime: Date.now() });
    const subscriptions = [
      this._state.patches$.subscribe((patch) => write({ type: 'state.patch', ...this._state.patchFor(patch, SCOPE), serverTime: Date.now() })),
      this._notify.notify$.subscribe((notify) => write({ type: 'notify', notify })),
      this._layouts.updated$.subscribe((updated) => write({ type: 'layout.updated', updated })),
      // `data.stale` лише підписнику джерела: клієнт без `?client=` не підписується (id тоді немає).
      this._data.stale$.subscribe((target) => {
        if (target.client === client) write({ type: 'data.stale', stale: { source: target.source } });
      }),
    ];
    const keepalive = setInterval(() => write({ type: 'clock', serverTime: Date.now() }), KEEPALIVE_MS);
    if (this._debug.isOn('web')) this._debug.record({ client: 'web', channel: 'sse', direction: 'in', kind: 'request', name: 'GET /api/ui/live' });
    // Закриття — за відповіддю (`openLiveStream`): у шифрованому каналі тіло запиту вже прочитане, і `close` запиту приходить одразу.
    stream.onClose(() => {
      if (this._debug.isOn('web')) this._debug.record({ client: 'web', channel: 'sse', direction: 'out', kind: 'message', name: 'close' });
      clearInterval(keepalive);
      if (client && WATCH_CLIENT_ID.test(client)) this._data.drop(client);
      subscriptions.forEach((subscription) => subscription.unsubscribe());
    });
  }

  /** Debug: кожне повідомлення потоку, крім пульсу і патчів самої гілки Debug. */
  private _record(message: LiveMessage) {
    if (message.type === 'clock' || !this._debug.isOn('web')) return;
    let payload: LiveMessage = message;
    if (message.type === 'state.patch') {
      const patch = stripDebugOps(message);
      if (!patch) return;
      payload = { ...patch, type: 'state.patch' } as LiveMessage;
    } else if (message.type === 'state.full') {
      payload = { ...message, state: stripDebugState(message.state) } as LiveMessage;
    }
    this._debug.record({ client: 'web', channel: 'sse', direction: 'out', kind: messageKind(message.type), name: message.type, payload });
  }
}
