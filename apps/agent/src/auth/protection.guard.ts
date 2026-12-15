import { CanActivate, ExecutionContext, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  isEncryptedBody,
  openBody,
  PROTECTION_WINDOW_MS,
  SIGN_HEADERS,
  verifyRequest,
} from '@macontrol/channel';
import { ProtectionNonceService, SecureChannelService } from '../channel';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { AGENT_CONFIG, type AgentConfig } from '../config/agent-config';
import { PairingService } from '../devices/services/pairing.service';
import { PROTECT, type ProtectMode } from './decorators/protect.decorator';
import { requestPath } from './helpers/request-path';
import type { AuthedRequest } from './types/principal.types';

const NO_BODY = new Uint8Array();

/**
 * Захист LAN-запитів за конфігом сервера (`docs/lan-channel-spec.md`): `sign` за замовчуванням, винятки — `@Protect`.
 * Mac і tailnet проходять як були. Іде після `AuthGuard`; після успіху кладе в запит `protectedDevice` і відмічає пристрій «щойно бачений» (після перерви — подія `connected`).
 */
@Injectable()
export class ProtectionGuard implements CanActivate {
  private readonly _tailnetPort: number;

  constructor(
    @Inject(AGENT_CONFIG) config: AgentConfig,
    private readonly _reflector: Reflector,
    private readonly _pairing: PairingService,
    private readonly _channel: SecureChannelService,
    private readonly _nonces: ProtectionNonceService,
  ) {
    this._tailnetPort = config.tailnetPort;
  }

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    if (requestPath(req, this._tailnetPort).type !== 'lan') return true;
    const mode = this._reflector.getAllAndOverride<ProtectMode | undefined>(PROTECT, [context.getHandler(), context.getClass()]) ?? 'sign';
    if (mode === 'plain') return true;
    const deviceId = mode === 'encrypt' ? this._open(req) : this._verify(req);
    const principal = req.auth?.principal;
    if (principal && 'deviceId' in principal && principal.deviceId !== deviceId) throw invalid();
    this._pairing.touchLocalDevice(deviceId);
    req.protectedDevice = deviceId;
    return true;
  }

  private _verify(req: AuthedRequest): number {
    const id = req.headers[SIGN_HEADERS.device];
    const stamp = req.headers[SIGN_HEADERS.time];
    const nonce = req.headers[SIGN_HEADERS.nonce];
    const sig = req.headers[SIGN_HEADERS.sig];
    if (typeof id !== 'string' || typeof stamp !== 'string' || typeof nonce !== 'string' || typeof sig !== 'string') {
      throw new AppException(API_ERROR_CODES.signatureRequired, 'Signature required', HttpStatus.FORBIDDEN);
    }
    const deviceId = Number(id);
    const time = Number(stamp);
    if (!Number.isSafeInteger(deviceId) || String(deviceId) !== id || !Number.isSafeInteger(time) || String(time) !== stamp) throw invalid();
    const key = this._deviceKey(deviceId, time);
    const input = { method: req.method, path: req.originalUrl, deviceId, time, nonce, body: req.rawBody ?? NO_BODY };
    if (!verifyRequest(key, input, sig) || !this._nonces.accept(deviceId, nonce, time)) throw invalid();
    return deviceId;
  }

  private _open(req: AuthedRequest): number {
    const body: unknown = req.body;
    if (!isEncryptedBody(body)) {
      throw new AppException(API_ERROR_CODES.encryptionRequired, 'Encrypted body required', HttpStatus.FORBIDDEN);
    }
    const key = this._deviceKey(body.d, body.t);
    let plain: unknown;
    try {
      plain = JSON.parse(openBody(key, { method: req.method, path: req.originalUrl }, body));
    } catch {
      throw invalid();
    }
    if (!this._nonces.accept(body.d, body.n, body.t)) throw invalid();
    req.body = plain;
    return body.d;
  }

  /** Ключ пристрою, якщо час у вікні і пристрій сполучений; інакше відмова без подробиць. */
  private _deviceKey(deviceId: number, time: number): Uint8Array {
    const publicKey = Number.isSafeInteger(deviceId) && deviceId > 0 ? this._pairing.localDeviceKey(deviceId) : null;
    if (!publicKey || Math.abs(Date.now() - time) > PROTECTION_WINDOW_MS) throw invalid();
    try {
      return this._channel.deviceBodyKey(publicKey, deviceId);
    } catch {
      throw invalid();
    }
  }
}

function invalid(): AppException {
  return new AppException(API_ERROR_CODES.protectionInvalid, 'Protection check failed', HttpStatus.FORBIDDEN);
}
