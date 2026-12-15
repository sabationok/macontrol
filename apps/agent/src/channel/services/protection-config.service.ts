import { Injectable, OnApplicationBootstrap, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import type { ProtectedRoute, ProtectionConfig } from '@macontrol/channel';
import { PROTECT, type ProtectMode } from '../../auth/decorators/protect.decorator';
import { SecureChannelService } from './secure-channel.service';

const ALL_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** Конфіг захисту для клієнтів: винятки зі `sign` збираються з `@Protect` один раз при старті. */
@Injectable()
export class ProtectionConfigService implements OnApplicationBootstrap {
  private readonly _routes: ProtectedRoute[] = [];

  constructor(
    private readonly _discovery: DiscoveryService,
    private readonly _scanner: MetadataScanner,
    private readonly _reflector: Reflector,
    private readonly _channel: SecureChannelService,
  ) {}

  onApplicationBootstrap(): void {
    for (const { metatype } of this._discovery.getControllers()) {
      if (!metatype) continue;
      const prefix = this._reflector.get<string | string[]>(PATH_METADATA, metatype);
      for (const name of this._scanner.getAllMethodNames(metatype.prototype)) {
        const handler = metatype.prototype[name];
        const method = this._reflector.get<RequestMethod | undefined>(METHOD_METADATA, handler);
        const mode = this._reflector.getAllAndOverride<ProtectMode | undefined>(PROTECT, [handler, metatype]);
        if (method === undefined || !mode) continue;
        const methods = method === RequestMethod.ALL ? ALL_METHODS : [RequestMethod[method]];
        const path = this._reflector.get<string | string[]>(PATH_METADATA, handler);
        for (const base of [prefix].flat()) {
          for (const suffix of [path].flat()) {
            const full = '/' + [base, suffix].join('/').split('/').filter(Boolean).join('/');
            for (const item of methods) this._routes.push({ method: item, path: full, mode });
          }
        }
      }
    }
  }

  config(): ProtectionConfig {
    return { v: 1, serverKey: this._channel.publicKey, default: 'sign', http: [...this._routes], ws: [], events: [] };
  }
}
