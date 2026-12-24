import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { DevicePairingApprovals, DevicePairingMode, EntryPoint } from '@macontrol/contracts';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import type { AuthedRequest } from '../../auth/types/principal.types';
import { AGENT_CONFIG, type AgentConfig } from '../../config/agent-config';
import { entryOfRequest, EntryLoginSettingsService } from '../../web-auth';
import { DevicesBridgeService } from './devices-bridge.service';
import { PairingService } from './pairing.service';
import { PAIRING_UNAVAILABLE, PAIRING_UNAVAILABLE_FALLBACK } from '../../web-ui/constants/pairing-channels';

/** Яке посилання сполучення показати браузеру, відкритому з цієї точки входу. */
const LINK_MODE: Readonly<Record<EntryPoint, DevicePairingMode>> = { local: 'local', lan: 'local', tailnet: 'tailnet', web: 'remote' };

/** Чому цей браузер не сполучає нові пристрої: так задано в «Хто дозволяє» його точки входу. */
const NOT_ALLOWED_NOTE = 'Нові пристрої звідси не дозволяються: так задано в налаштуваннях входу. Сполучи з Mac.';

/**
 * «Це ви?» з Web UI: хто з браузерів може дозволити новий пристрій, вирішує налаштування точки входу
 * (`devices.approve`: лише Mac, пристрої з «Керуванням» або всі, хто увійшов). Браузер на цьому Mac може завжди.
 * Відповідь іде тим самим `PairingService`, що й з Mac, тож перша відповідь виграє.
 */
@Injectable()
export class PairingApprovalsService {
  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _pairing: PairingService,
    private readonly _bridge: DevicesBridgeService,
    private readonly _entryLogin: EntryLoginSettingsService,
  ) {}

  allowed(req: Request): boolean {
    const principal = (req as AuthedRequest).auth?.principal;
    if (!principal) return false;
    if (principal.kind === 'agent') return true;
    const mode = this._entryLogin.effective(entryOfRequest(req, this._config.tailnetPort)).approveDevices;
    if (mode === 'off') return false;
    return mode === 'signed-in' || this._pairing.controlAllowed(principal.deviceId);
  }

  snapshot(req: Request): DevicePairingApprovals {
    if (!this.allowed(req)) return { allowed: false, requests: [], link: null, note: NOT_ALLOWED_NOTE };
    const snapshot = this._bridge.snapshot();
    const link = snapshot.pairing[LINK_MODE[entryOfRequest(req, this._config.tailnetPort).entry]];
    const note = link.url === null ? (PAIRING_UNAVAILABLE[link.reason] ?? PAIRING_UNAVAILABLE_FALLBACK).text : null;
    return { allowed: true, requests: snapshot.requests, link, note };
  }

  /** Відповідь на запит; запиту вже немає (відповіли деінде, протух) — 404, клієнт прибирає його. */
  answer(req: Request, requestId: string, approve: boolean) {
    this._require(req);
    const pending = this._pairing.pendingRequests().some((request) => request.id === requestId);
    if (!pending) throw new AppException(API_ERROR_CODES.pairingExpired, 'Pairing request is gone', HttpStatus.NOT_FOUND);
    // Лише Mac питає Touch ID; з вебу пристрій заходить без «Керування», його вмикає Mac.
    if (approve) this._pairing.approve(requestId, false);
    else this._pairing.deny(requestId);
  }

  /** «Новий код»: старі коди перестають діяти, посилання будується заново. */
  resetCodes(req: Request) {
    this._require(req);
    this._pairing.resetCodes();
  }

  private _require(req: Request) {
    if (!this.allowed(req)) {
      throw new AppException(API_ERROR_CODES.unauthorized, 'New devices can not be approved from here', HttpStatus.FORBIDDEN);
    }
  }
}
