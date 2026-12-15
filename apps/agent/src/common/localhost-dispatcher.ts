import dns from 'node:dns';
import type { LookupFunction } from 'node:net';
import { Agent, setGlobalDispatcher } from 'undici';

// macOS does not resolve Deploy Hub's *.localhost names through getaddrinfo.
const lookup: LookupFunction = (hostname, options, callback) => {
  const name = hostname.toLowerCase();
  if (name !== 'localhost' && !name.endsWith('.localhost')) {
    dns.lookup(hostname, options, callback);
    return;
  }

  const address = '127.0.0.1';
  if (options.all) callback(null, [{ address, family: 4 }]);
  else callback(null, address, 4);
};

export function installLocalhostDispatcher(): void {
  setGlobalDispatcher(new Agent({ connect: { lookup } }));
}
