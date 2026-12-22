import { proxyId } from '../../../transports/types/agent-proxy.types';
import { firstDuplicate } from './duplicates';
import type { ManifestCheck } from './manifest-check.types';

/** Id проксі модуля: `proxyId(protocol, provider)`. */
export const moduleProxyIds = (module: { proxies?: readonly { protocol: 'http' | 'ws'; provider: string }[] }): string[] =>
  (module.proxies ?? []).map((proxy) => proxyId(proxy.protocol, proxy.provider));

export const checkProxies: ManifestCheck = (module, fail) => {
  const duplicate = firstDuplicate(moduleProxyIds(module));
  if (duplicate !== undefined) fail(`проксі "${duplicate}" задекларовано двічі`);
};
