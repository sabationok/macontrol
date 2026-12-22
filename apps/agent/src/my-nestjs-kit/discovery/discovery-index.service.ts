// TEMP my-nestjs-kit shim — target: @my-nestjs-kit/discovery
import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { STATIC_CONTEXT } from '@nestjs/core/injector/constants';
import { classCapabilities, methodCapabilities } from './capability.decorator';

type Entry<V = unknown> = { readonly value: V; readonly instance: object };
type Handler = { instance: object; method: Function; options?: unknown };
type Index<T> = Map<string, Map<string, T>>;

function add<T extends { instance: object }>(index: Index<T>, capability: string, key: string, entry: T) {
  const group = index.get(capability) ?? new Map<string, T>();
  const previous = group.get(key);
  if (previous) {
    throw new Error(`Duplicate ${capability} "${key}" in ${previous.instance.constructor.name} and ${entry.instance.constructor.name}`);
  }
  group.set(key, entry);
  index.set(capability, group);
}

@Injectable()
export class DiscoveryIndexService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DiscoveryIndexService.name);
  private readonly classes: Index<Entry> = new Map();
  private readonly methods: Index<Handler> = new Map();
  private built = false;
  private failure?: Error;

  constructor(@Inject(DiscoveryService) private readonly discovery: DiscoveryService) {}

  onApplicationBootstrap() {
    this.ensureBuilt();
  }

  owners(capability: string): string[] {
    this.ensureBuilt();
    return [...(this.classes.get(capability)?.keys() ?? [])];
  }

  get<V = unknown>(capability: string, owner: string): Entry<V> | undefined {
    this.ensureBuilt();
    return this.classes.get(capability)?.get(owner) as Entry<V> | undefined;
  }

  method<F extends (...args: never[]) => unknown = (...args: unknown[]) => unknown>(capability: string, key: string): F | undefined {
    this.ensureBuilt();
    const entry = this.methods.get(capability)?.get(key);
    return entry?.method.bind(entry.instance) as F | undefined;
  }

  /** Keys of the decorated methods of one capability. */
  methodKeys(capability: string): string[] {
    this.ensureBuilt();
    return [...(this.methods.get(capability)?.keys() ?? [])];
  }

  /** The options a method decorator was given for this key. */
  methodOptions<O = unknown>(capability: string, key: string): O | undefined {
    this.ensureBuilt();
    return this.methods.get(capability)?.get(key)?.options as O | undefined;
  }

  capabilities(): string[] {
    this.ensureBuilt();
    return [...new Set([...this.classes.keys(), ...this.methods.keys()])];
  }

  private ensureBuilt() {
    if (this.failure) throw this.failure;
    if (this.built) return;
    try {
      for (const wrapper of this.discovery.getProviders()) {
        const type = wrapper.metatype;
        if (!type?.prototype || wrapper.inject != null || wrapper.isAlias || !wrapper.isDependencyTreeStatic()) continue;
        const { instance, isResolved } = wrapper.getInstanceByContextId(STATIC_CONTEXT);
        const declared = classCapabilities(type);
        const declaredMethods = methodCapabilities(type.prototype);
        if (!isResolved || !instance) {
          // A read before a declaring provider was created must not cache a partial index.
          if (declared.length > 0 || declaredMethods.length > 0) throw new Error(`Discovery index read before ${type.name} was created`);
          continue;
        }
        for (const { capability, owner, value } of declared) {
          add(this.classes, capability, owner, { value, instance });
        }
        for (const { capability, key, method, options } of declaredMethods) {
          add(this.methods, capability, key, { method, instance, options });
        }
      }
      this.built = true;
      for (const name of this.capabilities()) {
        const keys = [...this.owners(name), ...(this.methods.get(name)?.keys() ?? [])];
        this.logger.log(`${name} (${keys.length}): ${keys.join(', ')}`);
      }
    } catch (error) {
      this.failure = error instanceof Error ? error : new Error(String(error));
      throw this.failure;
    }
  }
}
