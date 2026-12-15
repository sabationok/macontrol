import { HttpStatus } from '@nestjs/common';
import { DEBUG_CLIENT_ACTION, type DebugClientReportKind, type DebugSessionClient } from '@macontrol/contracts';
import { Bot, BotAction, BotParams, BotSource, BotVia, type BotParamValue, type BotViaInfo } from '../bot';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { MACONTROL_BOT } from '../modules/constants/macontrol-bot';
import type { ModuleSource } from '../modules/types/module-source';
import { RELAY_PROXY_ID } from '../relay/constants/relay-proxy';
import { DEBUG_MODULE } from './constants/debug';
import { DebugRecorderService } from './services/debug-recorder.service';
import { DebugSessionsService } from './services/debug-sessions.service';

const SESSION_CLIENTS: readonly DebugSessionClient[] = ['all', 'web', 'mac', 'bot', 'worker'];
const REPORT_KINDS: readonly DebugClientReportKind[] = ['send.failed', 'cache.hit', 'render.error', 'node.unknown'];
const str = (value: BotParamValue | undefined, max = 200): string | null => (typeof value === 'string' && value ? value.slice(0, max) : null);

/**
 * Дії сторінок Debug. Вмикає й вимикає запис лише власник: аппка на Mac або локальний Web UI (LAN, tailnet), не
 * Telegram і не віддалений веб через webhooxy. Команди в Telegram немає. `client` — звіт клієнта про те, чого сервер
 * не бачить; приймається, лише поки його клієнт записується.
 */
@Bot(MACONTROL_BOT, { namespace: DEBUG_MODULE })
export class DebugBot {
  constructor(
    private readonly _sessions: DebugSessionsService,
    private readonly _recorder: DebugRecorderService,
  ) {}

  @BotAction('start')
  start(
    @BotParams('client') client: BotParamValue | undefined,
    @BotParams('minutes') minutes: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
    @BotVia() via: BotViaInfo,
  ) {
    this._assertOwner(source, via);
    const clientKind = SESSION_CLIENTS.find((kind) => kind === client) ?? 'all';
    this._sessions.start({ clientKind, minutes: typeof minutes === 'number' ? minutes : Number(minutes) || undefined, userId: source });
  }

  @BotAction('stop')
  stop(@BotSource() source: ModuleSource, @BotVia() via: BotViaInfo) {
    this._assertOwner(source, via);
    this._sessions.stop();
  }

  /** Очистити список «Подій» (записи в БД живуть до чистки). */
  @BotAction('clear')
  clear(@BotSource() source: ModuleSource, @BotVia() via: BotViaInfo) {
    this._assertOwner(source, via);
    this._recorder.clearRecent();
  }

  @BotAction(DEBUG_CLIENT_ACTION)
  client(
    @BotParams('kind') kind: BotParamValue | undefined,
    @BotParams('name') name: BotParamValue | undefined,
    @BotParams('correlationId') correlationId: BotParamValue | undefined,
    @BotParams('message') message: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ) {
    if (source === 'telegram') return;
    const client = source === 'mac' ? 'mac' : 'web';
    const reportKind = REPORT_KINDS.find((item) => item === kind);
    if (!reportKind || !this._recorder.isOn(client)) return;
    this._recorder.record({
      client,
      channel: source === 'mac' ? 'socket' : 'http',
      direction: 'in',
      kind: reportKind === 'render.error' || reportKind === 'node.unknown' || reportKind === 'send.failed' ? 'error' : 'client',
      name: `${reportKind} ${str(name) ?? ''}`.trim(),
      correlationId: str(correlationId, 80),
      payload: { report: reportKind, name: str(name), message: str(message, 2000) },
    });
  }

  private _assertOwner(source: ModuleSource, via: BotViaInfo) {
    if (source === 'mac' || (source === 'web' && via.proxy !== RELAY_PROXY_ID)) return;
    throw new AppException(API_ERROR_CODES.invalidCommand, 'Debug вмикають лише на Mac або в локальному Web UI', HttpStatus.FORBIDDEN);
  }
}
