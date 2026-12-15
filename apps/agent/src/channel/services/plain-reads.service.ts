import { Injectable, OnApplicationBootstrap, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { PLAIN_READ_WINDOW_MS, verifyPlainRead, type PlainReadInput } from '@macontrol/channel';
import { PLAIN_ON_LAN, type PlainOnLanKind } from '../../auth/decorators/plain-on-lan.decorator';

const MAX_SIGNATURES = 8192;

@Injectable()
export class PlainReadsService implements OnApplicationBootstrap {
  readonly routes: string[] = [];
  private readonly _seen = new Map<string, number>();
  private _nextSweep = 0;

  constructor(
    private readonly _discovery: DiscoveryService,
    private readonly _scanner: MetadataScanner,
    private readonly _reflector: Reflector,
  ) {}

  onApplicationBootstrap(): void {
    const routes = new Set<string>();
    for (const { metatype } of this._discovery.getControllers()) {
      if (!metatype) continue;
      const prefix = this._reflector.get<string | string[]>(PATH_METADATA, metatype);
      for (const name of this._scanner.getAllMethodNames(metatype.prototype)) {
        const handler = metatype.prototype[name];
        if (this._reflector.get<RequestMethod>(METHOD_METADATA, handler) !== RequestMethod.GET) continue;
        if (this._reflector.getAllAndOverride<PlainOnLanKind>(PLAIN_ON_LAN, [handler, metatype]) !== 'read') continue;
        const path = this._reflector.get<string | string[]>(PATH_METADATA, handler);
        for (const base of [prefix].flat()) {
          for (const suffix of [path].flat()) routes.add('/' + [base, suffix].join('/').split('/').filter(Boolean).join('/'));
        }
      }
    }
    this.routes.push(...routes);
  }

  accept(publicKey: string, input: PlainReadInput, sig: string): boolean {
    const now = Date.now();
    if (Math.abs(now - input.time) > PLAIN_READ_WINDOW_MS) return false;
    if (now >= this._nextSweep) {
      for (const [key, expiresAt] of this._seen) if (expiresAt < now) this._seen.delete(key);
      this._nextSweep = now + 1000;
    }
    // Не витісняємо чинні підписи навіть при переповненні.
    if (this._seen.has(sig) || this._seen.size >= MAX_SIGNATURES || !verifyPlainRead(publicKey, input, sig)) return false;
    this._seen.set(sig, input.time + PLAIN_READ_WINDOW_MS);
    return true;
  }
}
