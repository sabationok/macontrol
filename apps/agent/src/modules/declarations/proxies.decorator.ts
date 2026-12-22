import { createCapabilityDecorator } from '@my-nestjs-kit/discovery';
import type { AgentProxy } from '../../transports';

export const PROXIES = 'proxies';

/** On the service that serves them: proxies the module gives to the transport. */
export const Proxies = createCapabilityDecorator<readonly Omit<AgentProxy, 'id'>[]>(PROXIES);
