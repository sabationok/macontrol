// TEMP my-nestjs-kit shim — target: @my-nestjs-kit/nodes
// Copy of packages/nodes/src/nodes.registry.ts (my-nestjs-kit) + two strategies: discovery (default) and an explicit
// class list (`NodesModule.forRoot({ nodes })`), whose order is kept and whose metadata is read lazily.
import { Inject, Injectable, Logger, OnApplicationBootstrap, Optional, Type } from '@nestjs/common';
import { DiscoveryService, ModuleRef } from '@nestjs/core';
import { STATIC_CONTEXT } from '@nestjs/core/injector/constants';
import { BindNode, getNodeBindings } from './bind-node.decorator';
import { NodesHost, NodesHostOptions, NodesMap } from './nodes-host';

export const NODES_OPTIONS = Symbol('NODES_OPTIONS');

export interface NodesOptions {
  /**
   * Explicit owners' nodes: exactly these classes, in this order (the order is kept, unlike discovery).
   * Their `@BindNode` metadata is read on the first read of the registry, not at `forRoot` time.
   * Without it, the registry discovers every bound provider in the app.
   */
  nodes?: Type<unknown>[];
}

const EMPTY: ReadonlyMap<string, unknown> = new Map();

/**
 * Collects `@BindNode` providers into `host → key → instance`. Built on first read, and at
 * bootstrap at the latest, so a key taken twice fails the start instead of the first request.
 */
@Injectable()
export class NodesRegistry implements OnApplicationBootstrap {
  private readonly logger = new Logger('Nodes');
  private _hosts?: Map<string, Map<string, unknown>>;

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly moduleRef: ModuleRef,
    @Optional() @Inject(NODES_OPTIONS) private readonly options: NodesOptions = {},
  ) {}

  onApplicationBootstrap() {
    const hosts = this.hosts;
    if (hosts.size)
      this.logger.log(
        [...hosts]
          .map(([host, nodes]) => `${host}[${[...nodes.keys()].join(', ')}]`)
          .join(' '),
      );
  }

  /** An owner's nodes. Typed by the owner: `nodes.host<{ email: EmailSender }>('notifications')`. */
  host<M extends NodesMap = Record<string, unknown>>(
    name: string,
    options?: NodesHostOptions,
  ): NodesHost<M> {
    return new NodesHost<M>(
      name,
      () => this.hosts.get(name) ?? EMPTY,
      options,
    );
  }

  hostNames(): string[] {
    return [...this.hosts.keys()];
  }

  private get hosts(): Map<string, Map<string, unknown>> {
    return (this._hosts ??= this.collect());
  }

  private collect(): Map<string, Map<string, unknown>> {
    const hosts = new Map<string, Map<string, unknown>>();

    for (const { name, instance } of this.providers()) {
      for (const { host, key } of getNodeBindings(instance.constructor)) {
        const nodes = hosts.get(host) ?? new Map<string, unknown>();
        const taken = nodes.get(key);
        if (taken)
          throw new Error(
            `Node key "${host}:${key}" is taken by ${taken.constructor.name}, ${name} can't reuse it` +
              (taken !== instance && taken.constructor === instance.constructor
                ? ' (the class is provided in two modules)'
                : ''),
          );
        hosts.set(host, nodes.set(key, instance));
      }
    }

    return hosts;
  }

  /** Explicit list when given (in its order), otherwise every bound provider found by discovery. */
  private providers(): { name: string; instance: object }[] {
    if (this.options.nodes)
      return this.options.nodes.map((type) => ({
        name: type.name,
        instance: this.moduleRef.get(type, { strict: false }),
      }));

    return this.discovery
      .getProviders({ metadataKey: BindNode.KEY })
      .map((wrapper) => {
        const name = wrapper.metatype?.name ?? String(wrapper.token);
        if (!wrapper.isDependencyTreeStatic())
          throw new Error(
            `Node ${name} must be a singleton: request-scoped and transient providers can't be bound`,
          );
        // `instance` holds a bare prototype until the constructor ran, so it can't tell a created provider.
        if (!wrapper.getInstanceByContextId(STATIC_CONTEXT).isResolved)
          throw new Error(
            `Nodes were read before ${name} was created: read them in a lifecycle hook or a handler, not in a constructor or factory`,
          );
        return { name, instance: wrapper.instance };
      });
  }
}
