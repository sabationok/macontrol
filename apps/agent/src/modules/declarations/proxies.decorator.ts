import { createCapabilityDecorator } from '@my-nestjs-kit/discovery';
import type { AgentProxy } from '../../transports';

export const PROXIES = 'proxies';

export type ProxyDeclaration = Omit<AgentProxy, 'id'>;
/** Proxies built once from the owner instance (a `status()` that reads the owner's state). */
export type ProxiesFactory = (owner: object) => readonly ProxyDeclaration[];

/** On the service that serves them: proxies the module gives to the transport; a function receives the decorated instance. */
export const Proxies = createCapabilityDecorator<readonly ProxyDeclaration[] | ProxiesFactory>(PROXIES);
