// TEMP my-nestjs-kit shim — target: @my-nestjs-kit/nodes
// Copy of packages/nodes/src/nodes-host.ts. Deviation: the default error is macontrol's AppException (the kit's
// AppHttpException comes from @my-nestjs-kit/core, which is not installed here). Remove with the shim.
import { HttpStatus } from '@nestjs/common';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';

/** The owner's typed view of its nodes: `{ [key]: NodeClass }`. Types only, the runtime reads metadata. */
export type NodesMap = object;

export type NodeKey<M extends NodesMap> = Extract<keyof M, string>;

export interface NodesHostOptions {
  /** Error of `getOrFail` for an unknown key. Default: 500 "Service is unavailable." */
  notFound?: (host: string, key: string) => Error;
}

/**
 * One owner's nodes. Reads the registry on every call, so it can be taken in a constructor and
 * used once the app is up.
 */
export class NodesHost<M extends NodesMap = Record<string, unknown>> {
  constructor(
    readonly name: string,
    private readonly entries: () => ReadonlyMap<string, unknown>,
    private readonly options: NodesHostOptions = {},
  ) {}

  keys(): NodeKey<M>[] {
    return [...this.entries().keys()] as NodeKey<M>[];
  }

  has(key: string): boolean {
    return this.entries().has(key);
  }

  get<K extends NodeKey<M>>(key: K | string): M[K] | undefined {
    return this.entries().get(key) as M[K] | undefined;
  }

  getOrFail<K extends NodeKey<M>>(key: K | string): M[K] {
    const node = this.get<K>(key);
    if (node) return node;
    throw (
      this.options.notFound?.(this.name, String(key)) ??
      new AppException(
        API_ERROR_CODES.internal,
        'Service is unavailable.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      )
    );
  }
}
