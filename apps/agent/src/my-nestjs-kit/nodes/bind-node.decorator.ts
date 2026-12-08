// TEMP my-nestjs-kit shim — target: @my-nestjs-kit/nodes
// Copy of packages/nodes/src/bind-node.decorator.ts (my-nestjs-kit). Remove when the npm package fits Nest 11.
import { DiscoveryService } from '@nestjs/core';

/** Where a node sits: its owner (`host`) and the key the owner looks it up by. */
export interface NodeBinding {
  host: string;
  key: string;
}

export interface BindNodeOptions {
  /** Who provides the node (`liqPay`, `checkbox`, `local`). */
  provider?: string;
  /** What the node does (`webhooks`, `payments`, `sdk`). */
  type?: string;
  /**
   * With both `provider` and `type`, the node binds both ways: `provider → type` and `type → provider`.
   * `false` turns that off. Default `true`.
   */
  mirror?: boolean;
  /** Bindings beyond the mirrored pair. */
  bindings?: NodeBinding | NodeBinding[];
}

const discoverable = DiscoveryService.createDecorator<BindNodeOptions>();

/**
 * Binds a provider to its owners. `NodesRegistry` finds every bound provider and hands each owner its nodes.
 * One decorator per class; a second one replaces the first.
 */
export function BindNode(options: BindNodeOptions): ClassDecorator {
  if (!resolveNodeBindings(options).length)
    throw new Error('@BindNode needs provider + type or at least one binding');
  return discoverable(options) as ClassDecorator;
}
BindNode.KEY = discoverable.KEY;

/** The mirrored pair (when on) plus the extra bindings, without repeats. */
export function resolveNodeBindings({
  provider,
  type,
  mirror = true,
  bindings = [],
}: BindNodeOptions): NodeBinding[] {
  const all = [
    ...(mirror && provider && type
      ? [
          { host: provider, key: type },
          { host: type, key: provider },
        ]
      : []),
    ...(Array.isArray(bindings) ? bindings : [bindings]),
  ];
  const seen = new Set<string>();
  return all.filter(({ host, key }) => {
    const id = `${host}\u0000${key}`;
    return !seen.has(id) && seen.add(id);
  });
}

/** A class' `@BindNode` options, `undefined` for an unbound class. */
export function getNodeMeta(target: Function): BindNodeOptions | undefined {
  return Reflect.getMetadata(BindNode.KEY, target);
}

/** A class' bindings, `[]` for an unbound class. */
export function getNodeBindings(target: Function): NodeBinding[] {
  const meta = getNodeMeta(target);
  return meta ? resolveNodeBindings(meta) : [];
}
