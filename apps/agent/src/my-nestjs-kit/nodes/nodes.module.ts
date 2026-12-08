// TEMP my-nestjs-kit shim — target: @my-nestjs-kit/nodes
// Copy of packages/nodes/src/nodes.module.ts (my-nestjs-kit) + the `nodes` option (explicit strategy).
import { DynamicModule, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { NODES_OPTIONS, NodesOptions, NodesRegistry } from './nodes.registry';

/** Registers `NodesRegistry` once, globally. Owners inject the registry and read `host(name)`. */
@Module({})
export class NodesModule {
  /**
   * `forRoot()` — discovery of every `@BindNode` provider. `forRoot({ nodes: [A, B] })` — only these classes,
   * in this order. Nothing is scanned here: the registry reads the metadata on its first use.
   */
  static forRoot(options: NodesOptions = {}): DynamicModule {
    return {
      module: NodesModule,
      global: true,
      imports: [DiscoveryModule],
      providers: [{ provide: NODES_OPTIONS, useValue: options }, NodesRegistry],
      exports: [NodesRegistry],
    };
  }
}
