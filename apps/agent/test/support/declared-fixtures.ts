import 'reflect-metadata';
import type { DiscoveryService } from '@nestjs/core';
import { DiscoveryIndexService } from '@my-nestjs-kit/discovery';
import { ModuleDeclarationsService } from '../../src/modules/declarations';
import type { ModuleManifest } from '../../src/modules/types/module-manifest';

/** A discovery index over the given provider instances, as Nest would hand them: static, resolved, no `inject`. */
export function indexOf(...instances: object[]): DiscoveryIndexService {
  const wrappers = instances.map((instance) => ({
    metatype: instance.constructor,
    inject: null,
    isAlias: false,
    isDependencyTreeStatic: () => true,
    getInstanceByContextId: () => ({ instance, isResolved: true }),
  }));
  return new DiscoveryIndexService({ getProviders: () => wrappers } as unknown as DiscoveryService);
}

/** The modules the reader builds from these providers (views and the services that carry declarations). */
export function declaredModules(...instances: object[]): ModuleManifest[] {
  return new ModuleDeclarationsService(indexOf(...instances)).modules();
}
